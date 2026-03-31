const mongoose = require("mongoose");

const { Schema, model } = mongoose;

const clientSchema = new Schema({
    businessId:   { type: Schema.Types.ObjectId, ref: "Business", required: true },
    clientName:   { type: String, required: true },
    clientEmail:  { type: String, required: true },
    phone:        { type: String },
    address:      { type: String },
}, { timestamps: true });

const clientModel = model("Client", clientSchema);

module.exports = clientModel;
