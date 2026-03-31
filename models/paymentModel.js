const mongoose = require("mongoose");

const { Schema, model } = mongoose;

const paymentSchema = new Schema({
    invoiceId:     { type: Schema.Types.ObjectId, ref: "Invoice",  required: true },
    businessId:    { type: Schema.Types.ObjectId, ref: "Business", required: true },
    amountPaid:    { type: Number, required: true },
    paymentMethod: { type: String, required: true },
    paymentDate:   { type: String, required: true },
    note:          { type: String },
}, { timestamps: true });

const paymentModel = model("Payment", paymentSchema);

module.exports = paymentModel;
