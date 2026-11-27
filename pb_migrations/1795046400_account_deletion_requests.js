migrate((app) => {
  app.save(new Collection({
    name: "jadwalin_account_deletion_requests", type: "base",
    listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
    fields: [
      {name: "owner", type: "relation", collectionId: "_pb_users_auth_", required: true, maxSelect: 1},
      {name: "requested_at", type: "number", required: true, onlyInt: true, min: 1},
      {name: "status", type: "select", required: true, maxSelect: 1, values: ["pending"]},
    ],
    indexes: ["CREATE UNIQUE INDEX idx_account_deletion_owner ON jadwalin_account_deletion_requests (owner)"],
  }));
}, (app) => {
  app.delete(app.findCollectionByNameOrId("jadwalin_account_deletion_requests"));
});
