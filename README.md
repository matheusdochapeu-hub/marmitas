# 🍱 Marmitas & Nutri

Aplicativo PWA independente para **planejamento de marmitas, reconhecimento de plano alimentar da nutricionista (PDF, foto ou manual), cálculo de compras *in natura*, pesagem de potes na balança e lista de mercado personalizável**.

---

## ✨ Funcionalidades Principais

1. **👋 Identificação & Múltiplos Perfis**:
   - Ao abrir o app, o usuário se identifica (nome e ícone) e escolhe se o planejamento é individual ou para 2+ pessoas (casal/família).
2. **📄🖼️✍️ Entrada do Plano Alimentar da Nutricionista (PDF, Foto ou Manual)**:
   - Suporta envio de **PDF (`.pdf`)** com extração espacial de texto (`PDF.js`) e renderização das páginas para leitura em tela cheia.
   - Suporta **Foto / Print / Câmera** com reconhecimento automático via **OCR (`Tesseract.js`)**.
   - Suporta **colagem de texto** ou **preenchimento manual** de todas as refeições (Café da Manhã, Almoço, Lanche da Tarde e Jantar/Noite).
3. **⚖️ Calculadora *In Natura* por Período (`7`, `15`, `30` ou `N` dias) e Escopo**:
   - **🌟 Dia Todo**, **🍱 Só Marmitas de Almoço** e **🌙 Só Jantar**.
   - Fatores reais de cocção (Tabela Ornellas / UAN): **Carne Bovina `x1.67`**, **Peito de Frango `x1.39`**, **Carne Suína `x1.47`**, **Arroz `/2.2`**, **Macarrão `/2.5`**, **Batata-Doce `0.90x`** e **Feijão `/2.6`**.
   - Separação de carnes Almoço vs Jantar, substituição de carboidratos, ajuste de pães por pessoa e seleção de hortifrúti.
4. **🍱 Planejador de Produção & Montagem de Potes (Balança)**:
   - Guia de pesagem exata por pote por pessoa e checklist interativo da fornada.
5. **🛒 Lista de Mercado Editável + Itens Próprios & Exportação WhatsApp**:
   - Gera a lista a partir das marmitas, permite **adicionar itens próprios**, **atalhos rápidos**, **editar nome/quantidade/categoria/observação de qualquer item**, filtrar pendentes/comprados e copiar tudo pronto para o WhatsApp.

---

## 🧪 Testes Automatizados

```bash
node --test test/*.test.js
```
