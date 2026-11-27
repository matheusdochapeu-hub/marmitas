// ============================================================
//  MARMITAS & NUTRI - LEITOR DE PLANO ALIMENTAR EM PDF (PDF.js)
//  Extrai texto com reconstrução espacial e renderiza páginas
//  do PDF em imagens para visualização do plano da nutricionista.
// ============================================================

/**
 * Reconstrói linhas de texto respeitando a posição espacial (coordenadas X e Y)
 * de cada fragmento extraído pelo PDF.js.
 */
export function reconstructSpatialLines(items) {
  if (!items || !items.length) return '';

  const validItems = items
    .filter(it => it && typeof it.str === 'string' && it.str.length > 0 && it.transform)
    .map(it => ({
      str: it.str,
      x: it.transform[4],
      y: it.transform[5]
    }));

  if (validItems.length === 0) {
    return items.map(it => (it && it.str) || '').join('\n');
  }

  // Agrupa itens que estão na mesma linha horizontal (mesmo Y com tolerância de até 3.5 pontos)
  const rows = [];
  for (const item of validItems) {
    let matchedRow = null;
    for (const row of rows) {
      if (Math.abs(row.y - item.y) <= 3.5) {
        matchedRow = row;
        break;
      }
    }
    if (matchedRow) {
      matchedRow.items.push(item);
    } else {
      rows.push({
        y: item.y,
        items: [item]
      });
    }
  }

  // Ordena linhas do topo para a base (Y decrescente)
  rows.sort((a, b) => b.y - a.y);

  // Para cada linha, ordena da esquerda para a direita (X crescente)
  const lineStrings = rows.map(row => {
    row.items.sort((a, b) => a.x - b.x);
    return row.items
      .map(it => it.str)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
  }).filter(line => line.length > 0);

  return lineStrings.join('\n');
}

function ensurePdfWorkerConfigured() {
  if (typeof window === 'undefined' || !window.pdfjsLib) {
    throw new Error('A biblioteca de leitura de PDF (PDF.js) não está carregada no navegador.');
  }
  if (!window.pdfjsLib.GlobalWorkerOptions.workerSrc) {
    try {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('js/vendor/pdf.worker.min.js', window.location.href).href;
    } catch {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = './js/vendor/pdf.worker.min.js';
    }
  }
}

/**
 * Lê o arquivo PDF no navegador usando pdf.js, extrai todo o texto com reconstrução espacial
 * e também renderiza as páginas como imagens (DataURL JPEG) para visualização do plano original.
 */
export async function extractPdfTextAndPreviews(fileOrBlob, options = {}) {
  ensurePdfWorkerConfigured();

  const maxPreviewPages = options.maxPreviewPages || 4;
  const maxWidth = options.maxWidth || 1240;
  const quality = options.quality || 0.82;

  const arrayBuffer = await fileOrBlob.arrayBuffer();
  const pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const numPages = pdf.numPages;
  let fullText = '';
  let rawText = '';
  const pageImages = [];

  for (let p = 1; p <= numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const pageText = reconstructSpatialLines(content.items);
    const pageRaw = (content.items || []).map(it => (it && it.str) || '').join('\n');
    if (pageText) fullText += pageText + '\n';
    if (pageRaw) rawText += pageRaw + '\n';

    if (p <= maxPreviewPages && typeof document !== 'undefined') {
      try {
        const baseViewport = page.getViewport({ scale: 1.0 });
        const scale = Math.min(2.0, Math.max(1.0, maxWidth / (baseViewport.width || 600)));
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport }).promise;
        pageImages.push(canvas.toDataURL('image/jpeg', quality));
      } catch (renderErr) {
        console.warn(`[Marmitas] Não foi possível renderizar preview da página ${p} do PDF:`, renderErr);
      }
    }
  }

  const resultText = fullText.trim() ? fullText : rawText;

  return {
    text: resultText.trim(),
    fullText: fullText.trim(),
    rawText: rawText.trim(),
    numPages,
    pageImages
  };
}

/**
 * Compatibilidade direta: retorna o texto extraído do arquivo PDF.
 */
export async function extractTextFromPdfFile(fileOrBlob) {
  const res = await extractPdfTextAndPreviews(fileOrBlob, { maxPreviewPages: 1 });
  if (!res.text) {
    throw new Error('Este arquivo PDF não contém camada de texto selecionável (pode ser uma imagem escaneada).');
  }
  const strObj = new String(res.text);
  strObj.fullText = res.fullText;
  strObj.rawText = res.rawText;
  strObj.pageImages = res.pageImages;
  return strObj;
}
