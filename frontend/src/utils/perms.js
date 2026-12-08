// Agrupa as permissões para exibir nas telas de cargos.
export const GROUPS = [['Operações', k => k.startsWith('operations.') || k.startsWith('hr.')], ['Aulas', k => k.startsWith('lessons.')], ['Conteúdo', k => /^(documents|scripts|publications)\./.test(k)], ['Divisões', k => k === 'divisions.manage' || k === 'division.members'], ['Dashboard', k => k.startsWith('admin.')]]
