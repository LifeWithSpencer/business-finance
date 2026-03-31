const express = require("express");
const app = express();
require("dotenv").config();
const mongoose = require("mongoose");
const nodemailer = require("nodemailer");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const businessModel = require("./models/businessModel");
const clientModel   = require("./models/clientModel");
const invoiceModel  = require("./models/invoiceModel");
const paymentModel  = require("./models/paymentModel");

const port      = process.env.PORT;
const MONGO_URI = process.env.URI;
const JWT_SECRET = process.env.JWT_SECRET;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));


mongoose.connect(MONGO_URI)
    .then(() => {
        console.log("Connected to MongoDB");
    })
    .catch((err) => {
        console.log("Error connecting to MongoDB", err);
    });


const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
        user: "mahfuzasafa07@gmail.com",
        pass: process.env.GOOGLE_APP_PASSWORD,
    },
});

const authenticate = (req, res, next) => {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ message: "Access denied. No token provided." });
    }

    const token = authHeader.split(" ")[1];

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        req.business = decoded;
        next();
    } catch (err) {
        res.status(401).json({ message: "Invalid or expired token." });
    }
};

app.post("/register", (req, res) => {
    const { businessName, email, password, phone } = req.body;

    if (!businessName || !email || !password || !phone) {
        return res.status(400).json({ message: "All fields are required." });
    }

    businessModel.findOne({ email })
        .then((existing) => {
            if (existing) {
                return res.status(409).json({ message: "Email already registered." });
            }

            bcrypt.hash(password, 10)
                .then((hashedPassword) => {
                    const newBusiness = new businessModel({
                        businessName,
                        email,
                        password: hashedPassword,
                        phone,
                    });

                    newBusiness.save()
                        .then((business) => {
                            console.log("Business registered:", business._id);
                            res.status(201).json({ message: "Business registered successfully.", business: { id: business._id, businessName: business.businessName, email: business.email } });
                        })
                        .catch((err) => {
                            console.log("Error saving business", err);
                            res.status(500).json({ message: "Error registering business", error: err.message });
                        });
                })
                .catch((err) => {
                    res.status(500).json({ message: "Error hashing password", error: err.message });
                });
        })
        .catch((err) => {
            res.status(500).json({ message: "Error checking email", error: err.message });
        });
});

app.post("/login", (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({ message: "Email and password are required." });
    }

    businessModel.findOne({ email })
        .then((business) => {
            if (!business) {
                return res.status(404).json({ message: "Business not found." });
            }

            bcrypt.compare(password, business.password)
                .then((isMatch) => {
                    if (!isMatch) {
                        return res.status(401).json({ message: "Invalid credentials." });
                    }

                    const token = jwt.sign(
                        { id: business._id, businessName: business.businessName },
                        JWT_SECRET,
                        { expiresIn: "7d" }
                    );

                    console.log("Business logged in:", business._id);
                    res.json({ message: "Login successful.", token });
                })
                .catch((err) => {
                    res.status(500).json({ message: "Error comparing password", error: err.message });
                });
        })
        .catch((err) => {
            res.status(500).json({ message: "Error finding business", error: err.message });
        });
});

app.post("/addClient", authenticate, (req, res) => {
    const { clientName, clientEmail, phone, address } = req.body;

    if (!clientName || !clientEmail) {
        return res.status(400).json({ message: "Client name and email are required." });
    }

    const newClient = new clientModel({
        businessId: req.business.id,
        clientName,
        clientEmail,
        phone,
        address,
    });

    newClient.save()
        .then((client) => {
            console.log("Client added:", client._id);
            res.status(201).json({ message: "Client added successfully.", client });
        })
        .catch((err) => {
            console.log("Error adding client", err);
            res.status(500).json({ message: "Error adding client", error: err.message });
        });
});

app.get("/allClients", authenticate, (req, res) => {
    clientModel.find({ businessId: req.business.id })
        .then((clients) => {
            console.log(`Found ${clients.length} client(s)`);
            res.json({ total: clients.length, clients });
        })
        .catch((err) => {
            console.log("Error fetching clients", err);
            res.status(500).json({ message: "Error fetching clients", error: err.message });
        });
});

app.post("/createInvoice", authenticate, (req, res) => {
    const { clientId, items, dueDate, notes } = req.body;

    if (!clientId || !items || !items.length || !dueDate) {
        return res.status(400).json({ message: "clientId, items, and dueDate are required." });
    }

    const totalAmount = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);

    const invoiceNo = "INV-" + Date.now();

    const newInvoice = new invoiceModel({
        businessId: req.business.id,
        clientId,
        invoiceNo,
        items,
        totalAmount,
        dueDate,
        notes,
    });

    newInvoice.save()
        .then((invoice) => {
            console.log("Invoice created:", invoice._id);

            // Send invoice email to client
            clientModel.findById(clientId)
                .then((client) => {
                    if (client) {
                        const itemLines = items.map(i => `- ${i.description} (x${i.quantity}) @ ₦${i.unitPrice} = ₦${i.quantity * i.unitPrice}`).join("\n");

                        (async () => {
                            const info = await transporter.sendMail({
                                from: `"${req.business.businessName}" <${process.env.EMAIL_USER}>`,
                                to: client.clientEmail,
                                subject: `Invoice ${invoiceNo} from ${req.business.businessName}`,
                                text: `Hi ${client.clientName},\n\nYou have a new invoice.\n\nInvoice No: ${invoiceNo}\nDue Date: ${dueDate}\n\nItems:\n${itemLines}\n\nTotal: ₦${totalAmount}\n\nPlease make payment before the due date.\n\nThank you.`,
                            });
                            console.log("Invoice email sent: %s", info.messageId);
                        })();
                    }
                })
                .catch((err) => console.log("Error sending invoice email", err));

            res.status(201).json({ message: "Invoice created successfully.", invoice });
        })
        .catch((err) => {
            console.log("Error creating invoice", err);
            res.status(500).json({ message: "Error creating invoice", error: err.message });
        });
});

app.get("/allInvoices", authenticate, (req, res) => {
    const filter = { businessId: req.business.id };

    if (req.query.status) {
        filter.status = req.query.status;
    }

    invoiceModel.find(filter).populate("clientId", "clientName clientEmail")
        .then((invoices) => {
            console.log(`Found ${invoices.length} invoice(s)`);
            res.json({ total: invoices.length, invoices });
        })
        .catch((err) => {
            console.log("Error fetching invoices", err);
            res.status(500).json({ message: "Error fetching invoices", error: err.message });
        });
});

app.get("/invoice/:id", authenticate, (req, res) => {
    invoiceModel.findOne({ _id: req.params.id, businessId: req.business.id })
        .populate("clientId", "clientName clientEmail phone")
        .then((invoice) => {
            if (!invoice) {
                return res.status(404).json({ message: "Invoice not found." });
            }
            res.json({ invoice });
        })
        .catch((err) => {
            console.log("Error fetching invoice", err);
            res.status(500).json({ message: "Error fetching invoice", error: err.message });
        });
});

app.patch("/invoice/:id/status", authenticate, (req, res) => {
    const { status } = req.body;

    if (!status || !["paid", "cancelled"].includes(status)) {
        return res.status(400).json({ message: "Status must be 'paid' or 'cancelled'." });
    }

    invoiceModel.findOne({ _id: req.params.id, businessId: req.business.id })
        .then((invoice) => {
            if (!invoice) {
                return res.status(404).json({ message: "Invoice not found." });
            }

            if (invoice.status === status) {
                return res.status(400).json({ message: `Invoice is already ${status}.` });
            }

            invoice.status = status;
            invoice.save()
                .then((updated) => {
                    console.log(`Invoice ${status}:`, updated._id);

                    clientModel.findById(updated.clientId)
                        .then((client) => {
                            if (client) {
                                (async () => {
                                    const info = await transporter.sendMail({
                                        from: `"${req.business.businessName}" <${process.env.EMAIL_USER}>`,
                                        to: client.clientEmail,
                                        subject: `Invoice ${updated.invoiceNo} ${status.toUpperCase()}`,
                                        text: `Hi ${client.clientName},\n\nYour invoice ${updated.invoiceNo} of ₦${updated.totalAmount} has been marked as ${status}.\n\nThank you.`,
                                    });
                                    console.log("Status email sent: %s", info.messageId);
                                })();
                            }
                        })
                        .catch((err) => console.log("Error sending status email", err));

                    res.json({ message: `Invoice marked as ${status}.`, invoice: updated });
                })
                .catch((err) => {
                    console.log("Error updating invoice", err);
                    res.status(500).json({ message: "Error updating invoice", error: err.message });
                });
        })
        .catch((err) => {
            console.log("Error finding invoice", err);
            res.status(500).json({ message: "Error finding invoice", error: err.message });
        });
});

app.post("/recordPayment", authenticate, (req, res) => {
    const { invoiceId, amountPaid, paymentMethod, paymentDate, note } = req.body;

    if (!invoiceId || !amountPaid || !paymentMethod || !paymentDate) {
        return res.status(400).json({ message: "invoiceId, amountPaid, paymentMethod, and paymentDate are required." });
    }

    invoiceModel.findOne({ _id: invoiceId, businessId: req.business.id })
        .then((invoice) => {
            if (!invoice) {
                return res.status(404).json({ message: "Invoice not found." });
            }

            if (invoice.status === "cancelled") {
                return res.status(400).json({ message: "Cannot record payment for a cancelled invoice." });
            }

            const newPayment = new paymentModel({
                invoiceId,
                businessId: req.business.id,
                amountPaid,
                paymentMethod,
                paymentDate,
                note,
            });

            newPayment.save()
                .then((payment) => {
                    console.log("Payment recorded:", payment._id);

                    // Auto-mark invoice as paid
                    invoice.status = "paid";
                    invoice.save()
                        .then(() => console.log("Invoice auto-marked as paid:", invoice._id))
                        .catch((err) => console.log("Error updating invoice status", err));

                    res.status(201).json({ message: "Payment recorded successfully.", payment });
                })
                .catch((err) => {
                    console.log("Error recording payment", err);
                    res.status(500).json({ message: "Error recording payment", error: err.message });
                });
        })
        .catch((err) => {
            console.log("Error finding invoice", err);
            res.status(500).json({ message: "Error finding invoice", error: err.message });
        });
});

app.get("/allPayments", authenticate, (req, res) => {
    paymentModel.find({ businessId: req.business.id })
        .populate("invoiceId", "invoiceNo totalAmount dueDate")
        .then((payments) => {
            console.log(`Found ${payments.length} payment(s)`);
            res.json({ total: payments.length, payments });
        })
        .catch((err) => {
            console.log("Error fetching payments", err);
            res.status(500).json({ message: "Error fetching payments", error: err.message });
        });
});

app.get("/", (req, res) => {
    res.send("SmartInvoice API is running");
});


app.listen(port, () => {
    console.log(`server running on port ${port}`);
});
