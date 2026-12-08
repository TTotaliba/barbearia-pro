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

Pendências para uma etapa específica antes da comercialização: verificação de identidade/telefone e proteção contra abuso no agendamento público; cotas e monitoramento de convites; origem de redirecionamento validada no servidor; revogação imediata de links de imagens ao suspender uma loja (validade pública já reduzida para 5 minutos).
