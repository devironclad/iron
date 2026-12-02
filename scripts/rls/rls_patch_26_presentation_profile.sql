-- ==============================================================================
-- Perfil "presentation": acesso somente leitura ao menu Properties > Demo
-- Executar no SQL Editor do Supabase. Pode ser executado mais de uma vez.
-- ==============================================================================

BEGIN;

INSERT INTO ls_profiles (name, description)
VALUES ('View Presentation', 'Employee - Read-only access to Properties > Demo.')
ON CONFLICT (name) DO NOTHING;

-- Somente a página Demo e as abas da propriedade, sem edição.
-- Recursos não listados (outras páginas e ações) ficam bloqueados.
INSERT INTO ls_permissions (profile_id, resource_key, can_view, can_edit)
SELECT p.id, r.resource_key, TRUE, FALSE
FROM ls_profiles p
CROSS JOIN (VALUES
  ('page:properties:demo'),
  ('tab:general'),
  ('tab:amenities'),
  ('tab:values'),
  ('tab:acquisition'),
  ('tab:docs'),
  ('tab:tax'),
  ('tab:sales'),
  ('tab:strategy'),
  ('tab:links')
) AS r(resource_key)
WHERE p.name = 'View Presentation'
ON CONFLICT (profile_id, resource_key)
DO UPDATE SET can_view = EXCLUDED.can_view, can_edit = EXCLUDED.can_edit;

COMMIT;

-- Conferência
SELECT r.resource_key, r.can_view, r.can_edit
FROM ls_permissions r
JOIN ls_profiles p ON p.id = r.profile_id
WHERE p.name = 'View Presentation'
ORDER BY r.resource_key;
