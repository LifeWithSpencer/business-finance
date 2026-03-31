const mongoose = require("mongoose");

const { Schema, model } = mongoose;

const invoiceItemSchema = new Schema({
    description: { type: String, required: true },
    quantity:    { type: Number, required: true },
    unitPrice:   { type: Number, required: true },
}, { _id: false });

const invoiceSchema = new Schema({
    businessId:  { type: Schema.Types.ObjectId, ref: "Business", required: true },
    clientId:    { type: Schema.Types.ObjectId, ref: "Client",   required: true },
    invoiceNo:   { type: String, unique: true },
    items:       { type: [invoiceItemSchema], required: true },
    totalAmount: { type: Number, required: true },
    dueDate:     { type: String, required: true },
    status:      { type: String, default: "unpaid" },
    notes:       { type: String },
}, { timestamps: true });

const invoiceModel = model("Invoice", invoiceSchema);

module.exports = invoiceModel;
