# 🍱 Marmitas & Nutri — Matheus & Scarlet

Aplicativo PWA dedicado ao **planejamento de marmitas, cálculo de compras *in natura*, substituição de carnes e carboidratos, hortifrúti semanal, pesagem de potes na balança e gestão do diário alimentar da nutricionista** do casal Matheus & Scarlet.

> **Memória Central no Obsidian:** `[[Marmitas e Nutri]]` conectado a `[[Casa Maracaju 88]]`, `[[Nexo]]` e `[[Matrix Finance 360]]`.

---

## ✨ Funcionalidades Principais

0. **📄🖼️ Upload e Visualizador do Plano Alimentar da Nutricionista (PDF ou Imagem)**:
   - Permite subir o plano alimentar prescrito pela nutricionista para **Matheus** e **Scarlet** diretamente em **PDF (`.pdf`)** ou **Imagem/Foto (`.png`, `.jpg`, `.webp`, print ou câmera)** via botão ou *Drag & Drop*.
   - Renderiza as páginas do PDF como imagens para leitura em tela cheia (com zoom e paginação) e extrai automaticamente as refeições (`Manhã`, `Almoço`, `Tarde`, `Noite`) e gramaturas (com fallback automático de **OCR Tesseract.js** para imagens, fotos e PDFs escaneados).
1. **⚖️ Calculadora *In Natura* por Período (`7`, `15`, `30` ou `N` dias) e por Escopo**:
   - **🌟 Dia Todo**: Calcula café da manhã, marmitas de almoço, lanche da tarde e jantar.
   - **🍱 Só Marmitas de Almoço**: Calcula exclusivamente as carnes, carboidratos e legumes das marmitas.
   - **🌙 Só Jantar**: Calcula exclusivamente as carnes e pães do jantar/noite (`280g` carne pronta/noite para o casal).
2. **🥩🍗🐷 Divisão de Carnes + Separação Almoço vs Jantar**:
   - Fatores reais de cocção (Tabela Ornellas / UAN): **Carne Bovina `x1.67`** (~60% rend.), **Peito de Frango `x1.39`** (~72% rend.) e **Carne Suína `x1.47`** (~68% rend.).
   - Em **🌟 Dia Todo**, permite separar a carne do **Almoço** da carne do **Jantar** (ex.: **100% Frango no Almoço `2,53 kg`** + **100% Carne Vermelha no Jantar `3,27 kg`**, ou vice-versa, ou misto por dia).
3. **🍚🍝🍠 Substituição e Divisão de Carboidratos**:
   - Comparativo imediato no card para os `1.330g` cozidos de 7 almoços:
     `🍚 Arroz 602g (/2.2) • 🍝 Macarrão 532g (/2.5) • 🍠 Batata-Doce 1.48kg (0.90x c/ casca)`
   - Permite escolher `100% Arroz`, `100% Macarrão`, `100% Batata-Doce`, `Misto` ou ajustar quantos dias de cada carboidrato por semana.
4. **🥖 Controle Editável de Pães (Scarlet & Matheus)**:
   - Atalhos rápidos para quando a Scarlet não come pão (`👩‍💼🚫 Scarlet sem pão → 14 un`), come `1 pão/dia` (`21 un`), `Padrão (28 un)` ou digitação livre da quantidade total.
5. **🥗🍌 Hortifrúti Semanal do Casal**:
   - **Saladas**: Alface, Tomate, Tomate Cereja.
   - **Legumes para cozinhar**: Cenoura, Beterraba, Chuchu.
   - **Frutas da semana**: Banana (`1/dia` para cada), Maçã (`1/dia` Matheus), Uvas (`caixa 500g`), Mamão Papaia Grande + opcionais **Morango Congelado** e **Melancia (`1/4 a 1/2`)**.
6. **🍱 Planejador de Produção & Montagem de Potes (Balança)**:
   - Guia exato de pesagem por pote (`320g/pote` Matheus • `300g/pote` Scarlet), sabores de carne e carboidrato por pote e checklist passo a passo da fornada.
7. **🛒 Lista de Mercado Integrada + Exportação WhatsApp & Sync com Maracaju 88**:
   - Gera a lista de compras completa com checklist, estimativa de custo, envio direto para o WhatsApp e sincronização com o `Casa Maracaju 88`.

---

## 🧪 Testes Automatizados

```bash
node --test test/*.test.js
```
