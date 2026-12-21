# Roadmap — Etapa 4: Agendamento online
- [x] Banco, RPCs atômicas, RLS
- [x] Serviços sem duração obrigatória
- [x] Equipe
- [x] Site: agendamento, confirmação, WhatsApp, pedido de cancelamento
- [x] Painel: agenda, indicadores, filtros, status, remarcar, clientes
- [x] Disponibilidade
- [x] Testes

# Roadmap — Fase 5: Financeiro completo
- [x] Banco: regras de comissão, comissões por pagamento, repasse, relatórios no servidor
- [x] Painel do dono: indicadores ampliados, ano, comparação, por barbeiro/serviço
- [x] Comissões: regras e repasse
- [x] Relatórios + exportação PDF/Excel
- [x] Pagamento no atendimento (agenda)
- [x] Meu financeiro (barbeiro)
- [x] Testes e relatório

# Roadmap — Reformulação visual do Financeiro
- [x] Reorganizar visão geral, gráficos e detalhes expansíveis
- [x] Simplificar lançamentos, filtros, comissões e relatórios preservando funções
- [x] Verificar fluxos autenticados, exportações e telas desktop/celular sem alterar dados existentes

# Roadmap — Revisão prioritária de segurança
- [x] Auditar RLS, concessões, funções privilegiadas e isolamento entre barbearias
- [x] Verificar permissões de Superadmin, Dono e Barbeiro e proteção contra alteração de privilégios
- [x] Verificar exposição de chaves e proteção de dados pessoais, agenda e financeiro
- [x] Aplicar apenas correções necessárias e não destrutivas
- [x] Testar acessos legítimos e tentativas de acesso indevido; registrar pendências de comercialização

# Roadmap — Correções de segurança selecionadas
- [x] Impedir associação de reservas públicas a clientes existentes pelo telefone
- [x] Remover consulta pública de quantidade de agendamentos e limite baseado em telefone não verificado
- [x] Validar no servidor a origem do link de reenvio de convite
- [x] Confirmar validade de 5 minutos dos links públicos de imagens
- [x] Testar reservas, redirecionamento e limpeza dos dados de teste

Pendências para uma etapa específica antes da comercialização: proteção contra abuso no agendamento público; cotas e monitoramento de convites; revogação imediata de links de imagens ao suspender uma loja (validade pública já reduzida para 5 minutos).

# Roadmap — Sugestões de agenda com IA
- [x] Análise autenticada exclusiva do dono, dados reais sob RLS e sem identificação de clientes
- [x] Formulário e sugestões dentro da agenda, sem alterações automáticas
- [x] Testes de regras, acesso, resposta do modelo e verificação da aplicação

Verificação desta etapa: testes automatizados do formulário e servidor; resposta real do AI Gateway com dados fictícios; navegador e recusa no servidor com sessão real de Barbeiro. O fluxo do Dono não foi exercitado no navegador, pois a sessão disponível é de Barbeiro.
