// Regras do cadastro em funções puras (testáveis sem banco). Quem usa: auth.controller.js (register).
export const MAX_ATTEMPTS = 5
export const CODE_MINUTES = 30 // folga para quem usa o celular e alterna entre o site e o Habbo
// Um cadastro ainda NÃO verificado pela missão do Habbo pode ser reiniciado (novo código) quando:
//  - o código atual já não serve (expirou ou gastou as tentativas): senão a pessoa fica presa até 30 min sem conseguir concluir; ou
//  - quem pede sabe a senha que foi criada (é a mesma pessoa recomeçando: sem espera); ou
//  - o cadastro está parado há 30 min (regra antiga).
// Cadastro já verificado NUNCA é reiniciado (está aguardando aprovação). Recusado pode pedir de novo na hora (passa outra vez pela verificação e pela aprovação).
export const canRestartRegistration = ({ status, verified, live, stale, owner }) => status === 'recusado' ? true : status === 'pendente' && !verified && (Boolean(stale) || !live || Boolean(owner))
export const restartDeniedMessage = ({ status, verified }) => status === 'pendente' && verified
  ? 'Seu cadastro já foi enviado e está aguardando aprovação da administração.'
  : status === 'pendente' ? 'Já existe um cadastro em andamento para este nickname. Use a mesma senha que você criou para gerar um novo código ou aguarde o código atual expirar.'
  : 'Já existe um cadastro para este nickname.'
// Comparação da missão do Habbo: considera só letras e números (ignora maiúsculas, espaços, hífen/travessão e caracteres invisíveis).
const compact = s => String(s ?? '').normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]/g, '')
export const mottoHasCode = (motto, code) => Boolean(code) && compact(motto).includes(compact(code))
// Mostra o que o sistema LEU no Habbo (a missão é pública), para a pessoa saber se a alteração já chegou.
export const mottoMismatchMessage = motto => `Não encontramos o código na sua missão. ${String(motto ?? '').trim() ? `O Habbo nos mostrou a missão: "${String(motto).trim().slice(0, 60)}".` : 'O Habbo nos mostrou a missão vazia.'} Confira se salvou, aguarde cerca de um minuto e tente de novo.`
