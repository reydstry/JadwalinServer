const markers = "jadwalin_account_deletions";
const requests = "jadwalin_account_deletion_requests";

function first(app, collection, filter, params) {
  return app.findRecordsByFilter(collection, filter, "", 1, 0, params)[0];
}

function removeWhere(app, collection, filter, params) {
  for (const record of app.findRecordsByFilter(collection, filter, "", 0, 0, params)) app.delete(record);
}

// No user data is returned. Opaque former IDs allow old offline devices to learn
// that their cached owner was deleted, even after all its tokens are revoked.
exports.state = (e) => {
  const body = e.requestInfo().body || {};
  if (Object.keys(body).length !== 1 || !/^[a-z0-9]{15}$/.test(body.owner || "")) throw new BadRequestError();
  const marker = first(e.app, markers, "owner_hash = {:hash}", {hash: $security.sha256(body.owner)});
  return e.json(200, {deleted: !!marker});
};

exports.complete = (app, requestId) => {
  app.runInTransaction((tx) => {
    if (first(tx, markers, "request_id = {:id}", {id: requestId})) return;
    const request = tx.findRecordById(requests, requestId);
    const owner = request.getString("owner");
    const user = tx.findRecordById("users", owner);
    const marker = new Record(tx.findCollectionByNameOrId(markers));
    marker.set("owner_hash", $security.sha256(owner));
    marker.set("request_id", requestId);
    marker.set("deleted_at", Date.now());
    tx.save(marker);
    // Delete schedules while courses still exist: their deletion hooks need ownership.
    removeWhere(tx, "jadwal", "mata_kuliah.user = {:owner}", {owner});
    removeWhere(tx, "mata_kuliah", "user = {:owner}", {owner});
    removeWhere(tx, "jadwalin_email_challenges", "user = {:owner} || email = {:email}", {owner, email: user.email()});
    for (const collection of ["jadwalin_sync_receipts", "jadwalin_sync_deleted"]) {
      removeWhere(tx, collection, "owner = {:owner}", {owner});
    }
    tx.delete(request);
    tx.delete(user);
  });
  return {deleted: true};
};

exports.processPending = (app) => {
  const pending = app.findRecordsByFilter(requests, "status = 'pending'", "requested_at", 0, 0);
  for (const request of pending) {
    try { exports.complete(app, request.id); }
    catch (_) {
      // Retain the failed request and try again on the next tick. Never log PII.
      app.logger().error("Account deletion needs retry", "request", request.id);
    }
  }
};

exports.isDeleted = (app, owner) => !!owner && !!first(app, markers, "owner_hash = {:hash}", {hash: $security.sha256(owner)});

exports.assertActive = (app, owner) => {
  if (exports.isDeleted(app, owner) || !first(app, "users", "id = {:owner}", {owner})) {
    throw new UnauthorizedError();
  }
};
