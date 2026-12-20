// Regras do cadastro em funções puras (testáveis sem banco). Quem usa: auth.controller.js (register).
export const MAX_ATTEMPTS = 5
// Um cadastro ainda NÃO verificado pela missão do Habbo pode ser reiniciado (novo código) quando:
//  - o código atual já não serve (expirou ou gastou as tentativas): senão a pessoa fica presa até 30 min sem conseguir concluir; ou
//  - quem pede sabe a senha que foi criada (é a mesma pessoa recomeçando: sem espera); ou
//  - o cadastro está parado há 30 min (regra antiga).
// Cadastro já verificado NUNCA é reiniciado (está aguardando aprovação). Recusado só depois de 7 dias.
export const canRestartRegistration = ({ status, verified, live, stale, owner }) => status === 'recusado' ? Boolean(stale) : status === 'pendente' && !verified && (Boolean(stale) || !live || Boolean(owner))
export const restartDeniedMessage = ({ status, verified }) => status === 'pendente' && verified
  ? 'Seu cadastro já foi enviado e está aguardando aprovação da administração.'
  : status === 'pendente' ? 'Já existe um cadastro em andamento para este nickname. Use a mesma senha que você criou para gerar um novo código ou aguarde o código atual expirar.'
  : 'Já existe um cadastro para este nickname.'
