const collection = "jadwalin_account_deletion_requests";

function find(app, owner) {
  return app.findRecordsByFilter(collection, "owner = {:owner}", "", 1, 0, {owner})[0];
}

function result(record) {
  return record ? {id: record.id, status: record.getString("status"), requestedAt: record.getInt("requested_at")} : null;
}

exports.read = (e) => e.json(200, {request: result(find(e.app, e.auth.id))});

exports.submit = (e) => {
  // The authenticated session is the only source of account ownership.
  if (Object.keys(e.requestInfo().body || {}).length) throw new BadRequestError("Permintaan tidak memerlukan isian.");
  let record;
  e.app.runInTransaction((app) => {
    require(__hooks + "/jadwalin_account_deletion.js").assertActive(app, e.auth.id);
    record = find(app, e.auth.id);
    if (record) return;
    record = new Record(app.findCollectionByNameOrId(collection));
    record.set("owner", e.auth.id);
    record.set("requested_at", Date.now());
    record.set("status", "pending");
    app.save(record);
  });
  return e.json(200, {request: result(record)});
};

