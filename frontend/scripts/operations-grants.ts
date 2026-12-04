export const operationsRuntimeGrants = `
  GRANT SELECT, INSERT ON TABLE geofencing_preview_workspaces TO fyp_runtime;
  GRANT UPDATE (revision, snapshot) ON TABLE geofencing_preview_workspaces TO fyp_runtime;
  GRANT SELECT ON TABLE exhibition_operation_sites, exhibition_operation_assignments TO fyp_runtime;
  GRANT UPDATE (revision, snapshot) ON TABLE exhibition_operation_sites TO fyp_runtime;
  GRANT SELECT, INSERT ON TABLE exhibition_operation_events TO fyp_runtime;
  GRANT SELECT ON TABLE exhibition_operation_rule_sets TO fyp_runtime;
  GRANT SELECT, INSERT ON TABLE exhibition_operation_trace_tokens TO fyp_runtime;
  GRANT UPDATE (token, issued_at, revoked_at) ON TABLE exhibition_operation_trace_tokens TO fyp_runtime;
  GRANT INSERT ON TABLE exhibition_operation_inventory_outbox TO fyp_runtime;
  GRANT SELECT (site_id, revision, acknowledged_at) ON TABLE exhibition_operation_inventory_outbox TO fyp_runtime;
  GRANT SELECT, INSERT ON TABLE exhibition_operation_attachments TO fyp_runtime;
  GRANT SELECT, INSERT ON TABLE exhibition_operation_consignment_tokens TO fyp_runtime;
  GRANT UPDATE (token, issued_at, revoked_at) ON TABLE exhibition_operation_consignment_tokens TO fyp_runtime;
`;
