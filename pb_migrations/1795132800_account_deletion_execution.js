migrate((app) => {
  app.save(new Collection({
    name: "jadwalin_account_deletions", type: "base",
    listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
    fields: [
      {name: "owner_hash", type: "text", required: true, min: 64, max: 64, pattern: "^[a-f0-9]{64}$"},
      {name: "request_id", type: "text", required: true, min: 15, max: 15},
      {name: "deleted_at", type: "number", required: true, onlyInt: true, min: 1},
    ],
    indexes: [
      "CREATE UNIQUE INDEX idx_account_deleted_owner ON jadwalin_account_deletions (owner_hash)",
      "CREATE UNIQUE INDEX idx_account_deleted_request ON jadwalin_account_deletions (request_id)",
    ],
  }));
}, (app) => {
  app.delete(app.findCollectionByNameOrId("jadwalin_account_deletions"));
});
