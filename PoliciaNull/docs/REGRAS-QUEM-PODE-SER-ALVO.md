# Quem pode ser alvo em cada tela

Resumo das regras que o backend aplica hoje (as telas devem avisar o mesmo). Se mudar uma regra, atualize esta tabela e o texto de ajuda em `frontend/src/config/operations.js`.

| Tela | Quem pode ser o alvo | Regras extras |
|---|---|---|
| Promoções, Rebaixamentos, Advertências | Militar do System com status ativo ou suspenso | Ninguém age em si mesmo; só age sobre patente inferior à sua (Administração Máxima é exceção); promoção/rebaixamento respeita o teto da patente de quem registra |
| Demissões | Militar ativo ou suspenso | Mesma hierarquia; bloqueia o acesso e remove das divisões |
| Lista Negra | Qualquer nickname que exista no Habbo (do System ou não) | Se a pessoa já tem conta, ela é bloqueada; quem está na lista não pode ser contratado nem se cadastrar |
| Contratos | Nickname que exista no Habbo, sem cadastro ou com cadastro pendente | Não pode estar na lista negra nem ter contrato ativo; a patente do contrato vale quando o cadastro for aprovado |
| Vendas de Cargos | Militar **ativo** do System | Muda a patente para o cargo escolhido; hierarquia e teto como nas promoções; anulável (desfaz a patente) |
| Registrar aula (alunos) | Qualquer nickname válido (militar ou não) | O professor não pode ser aluno; só quem é de uma divisão responsável pela aula registra; alunos que são do System ganham a aula no histórico do perfil |
| Avais e Troca de Nick | Apenas o próprio usuário logado | Quem decide não pode decidir o próprio pedido |
| Solicitar cadastro (público) | Qualquer nickname verificado pela missão do Habbo | Fica pendente até um administrador aprovar |
