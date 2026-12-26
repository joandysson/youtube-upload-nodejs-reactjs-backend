const mongoose = require("mongoose");
const { S3Client, DeleteObjectCommand } = require("@aws-sdk/client-s3");
const fs = require("fs");
const path = require("path");
const { promisify } = require("util");

const s3 = new S3Client({});

const PostSchema = new mongoose.Schema({
  name: String,
  size: Number,
  key: String,
  url: String,
  createdAt: {
    type: Date,
    default: Date.now
  }
});

PostSchema.pre("save", function() {
  if (!this.url) {
    this.url = `${process.env.APP_URL}/files/${this.key}`;
  }
});

PostSchema.pre("deleteOne", { document: true, query: false }, function() {
  if (process.env.STORAGE_TYPE === "s3") {
    return s3
      .send(new DeleteObjectCommand({
        Bucket: process.env.BUCKET_NAME,
        Key: this.key
      }))
      .then(response => {
        console.log(response.$metadata?.httpStatusCode);
      })
      .catch(response => {
        console.log(response.$metadata?.httpStatusCode);
      });
  } else {
    return promisify(fs.unlink)(
      path.resolve(__dirname, "..", "..", "tmp", "uploads", this.key)
    );
  }
});

module.exports = mongoose.model("Post", PostSchema);
