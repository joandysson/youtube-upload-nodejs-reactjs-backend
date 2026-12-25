const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { once } = require("node:events");

process.env.STORAGE_TYPE = "local";
const app = require("../src/index");
const Post = require("../src/models/Post");
const uploadDir = path.resolve(__dirname, "../tmp/uploads");

test("upload/list/delete works with local storage and mocked persistence", async (t) => {
  await fs.mkdir(uploadDir, { recursive: true });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = "http://127.0.0.1:" + server.address().port;
  let created;
  t.mock.method(Post, "create", async (value) => {
    created = { ...value, id: "test-post" };
    return created;
  });
  t.mock.method(Post, "find", async () => [created]);
  t.mock.method(Post, "findById", async (id) =>
    id === "test-post" ? { deleteOne: () => fs.unlink(path.join(uploadDir, created.key)) } : null
  );

  const form = new FormData();
  form.set("file", new Blob(["image test data"], { type: "image/png" }), "test.png");
  const up = await fetch(base + "/posts", { method: "POST", body: form });
  assert.equal(up.status, 200);
  const post = await up.json();
  assert.equal(post.name, "test.png");
  assert.match(post.key, /^[0-9a-f]{32}-test\.png$/);
  assert.equal(await fs.readFile(path.join(uploadDir, post.key), "utf8"), "image test data");
  t.after(() => fs.rm(path.join(uploadDir, post.key), { force: true }));

  const list = await fetch(base + "/posts");
  assert.equal(list.status, 200);
  assert.deepEqual(await list.json(), [post]);
  assert.equal((await fetch(base + "/posts/test-post", { method: "DELETE" })).status, 200);
  await assert.rejects(fs.stat(path.join(uploadDir, post.key)));
  assert.equal((await fetch(base + "/posts/missing", { method: "DELETE" })).status, 404);
});

test("S3 storage config uses AWS SDK v3 without contacting S3", () => {
  const filename = require.resolve("../src/config/multer");
  delete require.cache[filename];
  const previous = process.env.STORAGE_TYPE;
  const previousBucket = process.env.BUCKET_NAME;
  process.env.STORAGE_TYPE = "s3";
  process.env.BUCKET_NAME = "not-a-real-test-bucket";
  try {
    const config = require("../src/config/multer");
    assert.equal(typeof config.storage._handleFile, "function");
  } finally {
    delete require.cache[filename];
    process.env.STORAGE_TYPE = previous;
    if (previousBucket === undefined) delete process.env.BUCKET_NAME;
    else process.env.BUCKET_NAME = previousBucket;
  }
});
