const mongoose = require("mongoose");

const { Schema, model } = mongoose;

const businessSchema = new Schema({
    businessName:  { type: String, required: true },
    email:         { type: String, required: true, unique: true },
    password:      { type: String, required: true },
    phone:         { type: String, required: true },
}, { timestamps: true });

const businessModel = model("Business", businessSchema);

module.exports = businessModel;
