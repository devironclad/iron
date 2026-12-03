-- ==============================================================================
-- Nova permissão: action:export_requests (botão Export em Requests)
-- Concede apenas ao perfil Administrator; os demais ajustam em Access.
-- Pode ser executado mais de uma vez.
-- ==============================================================================

INSERT INTO ls_permissions (profile_id, resource_key, can_view, can_edit)
SELECT id, 'action:export_requests', TRUE, TRUE
FROM ls_profiles
WHERE name = 'Administrator'
ON CONFLICT (profile_id, resource_key) DO NOTHING;
