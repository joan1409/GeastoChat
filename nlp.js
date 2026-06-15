// ============================================================
// nlp.js - Motor de comprensión de lenguaje natural
// Detecta gastos, montos, categorías y consultas en español
// ============================================================

const CATEGORY_KEYWORDS = {
  "Comida": [
    "almuerzo","almorcé","almorce","cena","cené","cene","desayuno","desayuné","desayune",
    "café","cafe","comida","comí","coми","restaurante","restaurant","pizza","hamburguesa",
    "hamburguesas","pan","panes","yuca","carne","pollo","pescado","fruta","frutas","verdura",
    "verduras","mercado","supermercado","snack","merienda","postre","helado","jugo","bebida",
    "refresco","gaseosa","cerveza","panadería","panaderia","comer","cocina","arepa","empanada",
    "tacos","sushi","sandwich","sándwich"
  ],
  "Transporte": [
    "gasolina","gasoline","combustible","taxi","uber","cabify","bus","autobús","autobus",
    "metro","tren","pasaje","pasajes","transporte","peaje","parqueo","parking","estaciónamiento",
    "estacionamiento","moto","carro","auto","vehículo","vehiculo","mecánico","mecanico",
    "llantas","aceite","lavado"
  ],
  "Salud": [
    "farmacia","medicina","medicinas","médico","medico","doctor","consulta","hospital",
    "clínica","clinica","pastillas","vitaminas","dentista","odontólogo","odontologo",
    "receta","seguro médico","laboratorio","examen"
  ],
  "Hogar": [
    "alquiler","renta","arriendo","luz","electricidad","factura de agua","gas","internet","cable",
    "limpieza","detergente","muebles","decoración","decoracion","ferretería","ferreteria",
    "reparación","reparacion","mantenimiento","jabón","jabon","papel higiénico","escoba"
  ],
  "Entretenimiento": [
    "cine","película","pelicula","netflix","spotify","juego","videojuego","concierto",
    "salida","fiesta","bar","discoteca","streaming","suscripción","suscripcion","boletos",
    "entradas","diversión","diversion","parque"
  ],
  "Ropa": [
    "ropa","camisa","camiseta","pantalón","pantalon","zapatos","tenis","vestido","chaqueta",
    "abrigo","calcetines","medias","ropa interior","accesorios"
  ],
  "Educación": [
    "libro","libros","curso","colegiatura","matrícula","matricula","universidad","escuela",
    "útiles","utiles","material escolar","clases","tutoría","tutoria","capacitación","capacitacion"
  ],
  "Otros": []
};

// Palabras que indican unidades/cantidades, no montos en dinero
const QUANTITY_WORDS = [
  "botella","botellas","unidad","unidades","pan","panes","hamburguesa","hamburguesas",
  "almuerzo","almuerzos","cena","cenas","desayuno","desayunos","café","cafes","cafés",
  "kilo","kilos","kg","libra","libras","docena","docenas","paquete","paquetes",
  "caja","cajas","litro","litros","unidades"
];

// Verbos / frases que indican registro de un gasto
const EXPENSE_VERBS = [
  "gasté","gaste","gasto","compré","compre","compro","pagué","pague","pago",
  "almorcé","almorce","desayuné","desayune","cené","cene","invertí","inverti"
];

// Frases que indican una consulta (no un registro)
const QUERY_PATTERNS = [
  /cu[aá]nto\s+(he\s+)?gast/i,
  /en\s+qu[eé]\s+he\s+gastado/i,
  /mu[eé]strame/i,
  /muestrame/i,
  /mu[eé]stra/i,
  /ver\s+(mis\s+)?gastos/i,
  /reporte/i,
  /informe/i,
  /resumen/i,
  /gr[aá]fico/i,
  /categor[ií]a\s+(con\s+)?(mayor|menor)/i,
  /qu[eé]\s+porcentaje/i,
  /balance/i,
  /total/i
];

/**
 * Determina si un texto es una consulta (pregunta/reporte) o un registro de gasto
 */
function isQuery(text) {
  const t = text.trim();
  // Si empieza con signo de pregunta o termina con ?, es muy probable que sea consulta
  if (/\?/.test(t)) return true;
  for (const pattern of QUERY_PATTERNS) {
    if (pattern.test(t)) return true;
  }
  return false;
}

/**
 * Normaliza texto: minúsculas, sin tildes para comparación de keywords
 */
function normalize(text) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/**
 * Extrae todos los números (con posible decimal) del texto junto con su posición
 * y el contexto de palabras alrededor (para detectar si son cantidades o montos)
 */
function extractNumbers(text) {
  const regex = /\$?\s*(\d+(?:[.,]\d{1,2})?)/g;
  const matches = [];
  let m;
  while ((m = regex.exec(text)) !== null) {
    const raw = m[1].replace(",", ".");
    matches.push({
      value: parseFloat(raw),
      index: m.index,
      length: m[0].length,
      hasDollarSign: m[0].includes("$"),
      fullMatch: m[0]
    });
  }
  return matches;
}

/**
 * Detecta la categoría más probable según palabras clave en el texto
 */
function detectCategory(text, customCategories = []) {
  const normalized = normalize(text);
  const words = normalized.split(/[\s,.;]+/);

  // Primero revisar categorías personalizadas (por nombre o keywords del usuario)
  for (const cat of customCategories) {
    if (cat.keywords && cat.keywords.length) {
      for (const kw of cat.keywords) {
        if (normalized.includes(normalize(kw))) {
          return cat.name;
        }
      }
    }
    if (normalized.includes(normalize(cat.name))) {
      return cat.name;
    }
  }

  // Luego categorías predefinidas
  let bestCategory = "Otros";
  let bestScore = 0;

  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    for (const kw of keywords) {
      const kwNorm = normalize(kw);
      if (normalized.includes(kwNorm)) {
        // Preferir coincidencias más largas (más específicas)
        const score = kwNorm.length;
        if (score > bestScore) {
          bestScore = score;
          bestCategory = category;
        }
      }
    }
  }

  return bestCategory;
}

/**
 * Determina cuál de los números extraídos representa el MONTO del gasto
 * (y no una cantidad de artículos), basándose en:
 *  - presencia del símbolo $
 *  - palabras "por" / "en" cercanas que introducen el precio
 *  - palabras de cantidad (botellas, panes, etc.) cerca de un número -> esa es cantidad, no monto
 */
function detectAmount(text, numbers) {
  if (numbers.length === 0) return null;
  if (numbers.length === 1) return numbers[0].value;

  const normalized = normalize(text);

  // 1) Si alguno tiene signo $, ese es el monto
  const withDollar = numbers.filter(n => n.hasDollarSign);
  if (withDollar.length === 1) return withDollar[0].value;
  if (withDollar.length > 1) {
    // tomar el que va después de "por" o "en" si existe, si no el último
    return withDollar[withDollar.length - 1].value;
  }

  // 2) Buscar patrón "por <num>" o "en <num>" -> ese número es el monto final
  //    Ej: "Compré 2 botellas de agua por 4" -> 4 es el monto
  //    Ej: "Gasté 12 en 3 almuerzos" -> 12 es el monto (aparece antes de "en")
  const porMatch = text.match(/por\s+\$?\s*(\d+(?:[.,]\d{1,2})?)/i);
  if (porMatch) {
    return parseFloat(porMatch[1].replace(",", "."));
  }

  // 3) Patrón "gasté/gasto <num> en ..." -> el primer número después del verbo es el monto
  const gasteMatch = text.match(/(?:gast[eé€]|pagu[eé]|invert[ií])\s+\$?\s*(\d+(?:[.,]\d{1,2})?)/i);
  if (gasteMatch) {
    return parseFloat(gasteMatch[1].replace(",", "."));
  }

  // 4) "compré <cantidad> <unidad> ... por <monto>" ya cubierto arriba.
  //    Si llegamos aquí con varios números, comprobar si alguno está
  //    inmediatamente antes de una QUANTITY_WORD -> ese es cantidad, descartarlo
  const candidateAmounts = [];
  for (const num of numbers) {
    const after = text.slice(num.index + num.length, num.index + num.length + 25);
    const afterNorm = normalize(after);
    const isFollowedByQuantityWord = QUANTITY_WORDS.some(qw => {
      const re = new RegExp("^\\s*(de\\s+)?" + normalize(qw));
      return re.test(afterNorm);
    });
    if (!isFollowedByQuantityWord) {
      candidateAmounts.push(num.value);
    }
  }

  if (candidateAmounts.length > 0) {
    // tomar el último candidato (suele ser el precio final)
    return candidateAmounts[candidateAmounts.length - 1];
  }

  // 5) Fallback: el primer número
  return numbers[0].value;
}

/**
 * Limpia el texto para obtener una "descripción" del gasto
 * (quita verbos de gasto y signos de moneda, deja lo esencial)
 */
function extractDescription(text) {
  let desc = text.trim();
  // Capitalizar primera letra
  desc = desc.charAt(0).toUpperCase() + desc.slice(1);
  if (desc.length > 60) desc = desc.slice(0, 60) + "...";
  return desc;
}

/**
 * Parsea un mensaje de gasto y devuelve { amount, category, description, raw }
 * Devuelve null si no se pudo detectar un monto.
 */
function parseExpense(text, customCategories = []) {
  const numbers = extractNumbers(text);
  if (numbers.length === 0) return null;

  const amount = detectAmount(text, numbers);
  if (amount === null || isNaN(amount) || amount <= 0) return null;

  const category = detectCategory(text, customCategories);
  const description = extractDescription(text);

  return {
    amount: Math.round(amount * 100) / 100,
    category,
    description,
    raw: text
  };
}

// ============================================================
// Parsing de consultas
// ============================================================

/**
 * Analiza una consulta en lenguaje natural y devuelve un objeto
 * describiendo qué tipo de reporte/respuesta se necesita.
 *
 * Tipos posibles de retorno:
 *  { type: 'total', period: 'today'|'week'|'month'|'custom', ... }
 *  { type: 'top_category' }
 *  { type: 'bottom_category' }
 *  { type: 'category_detail', category: 'Comida' }
 *  { type: 'report', period: ... }
 *  { type: 'percentage', category: 'Comida' }
 */
function parseQuery(text, knownCategories = []) {
  const normalized = normalize(text);

  // Determinar periodo
  let period = null;
  if (/\bhoy\b/.test(normalized)) period = "today";
  else if (/\besta\s+semana\b|\bsemanal\b/.test(normalized)) period = "week";
  else if (/\beste\s+mes\b|\bmensual\b/.test(normalized)) period = "month";
  else if (/\bayer\b/.test(normalized)) period = "yesterday";

  // Categoría con mayor / menor gasto
  if (/categor[ií]a\s+(con\s+)?mayor|en\s+qu[eé]\s+he\s+gastado\s+m[aá]s|mayor\s+gasto/.test(normalized)) {
    return { type: "top_category", period };
  }
  if (/categor[ií]a\s+(con\s+)?menor|menor\s+gasto/.test(normalized)) {
    return { type: "bottom_category", period };
  }

  // ¿Qué porcentaje representa X?
  const pctMatch = normalized.match(/porcentaje.*?(?:de|en|representa)\s+([a-zñáéíóú]+)/);
  if (pctMatch) {
    const cat = matchCategoryName(pctMatch[1], knownCategories);
    if (cat) return { type: "percentage", category: cat, period };
  }

  // Mostrar gastos de una categoría específica: "muéstrame mis gastos de comida"
  const catDetailMatch = normalized.match(/gastos?\s+(?:de|en)\s+([a-zñáéíóú]+)/);
  if (catDetailMatch) {
    const cat = matchCategoryName(catDetailMatch[1], knownCategories);
    if (cat) return { type: "category_detail", category: cat, period };
  }

  // Reporte / gráfico
  if (/reporte|informe|gr[aá]fico|resumen/.test(normalized)) {
    if (/personalizad|rango|desde|hasta|entre/.test(normalized)) {
      return { type: "report", period: "custom" };
    }
    return { type: "report", period: period || "month" };
  }

  // Total general (¿cuánto gasté...?)
  if (/cu[aá]nto\s+(he\s+)?gast/.test(normalized)) {
    return { type: "total", period: period || "all" };
  }

  // Balance / total genérico
  if (/total|balance/.test(normalized)) {
    return { type: "total", period: period || "all" };
  }

  // Default: tratar como reporte mensual
  return { type: "report", period: "month" };
}

/**
 * Intenta hacer match entre una palabra mencionada y una categoría conocida
 */
function matchCategoryName(word, knownCategories) {
  const wNorm = normalize(word);
  // map de sinónimos comunes
  const synonyms = {
    "comida": "Comida",
    "comer": "Comida",
    "transporte": "Transporte",
    "transportes": "Transporte",
    "salud": "Salud",
    "hogar": "Hogar",
    "casa": "Hogar",
    "entretenimiento": "Entretenimiento",
    "diversion": "Entretenimiento",
    "ropa": "Ropa",
    "educacion": "Educación",
    "otros": "Otros"
  };
  if (synonyms[wNorm]) return synonyms[wNorm];

  for (const cat of knownCategories) {
    if (normalize(cat).includes(wNorm) || wNorm.includes(normalize(cat))) {
      return cat;
    }
  }
  return null;
}

// Exportar para uso en navegador (script global) y módulos
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    parseExpense,
    parseQuery,
    isQuery,
    detectCategory,
    CATEGORY_KEYWORDS,
    normalize
  };
}
