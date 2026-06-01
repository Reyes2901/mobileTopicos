// src/lib/utils.ts
import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Función para combinar clases de Tailwind CSS
 * Usa clsx para condiciones y tailwind-merge para resolver conflictos
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Extrae información de un mensaje de venta en lenguaje natural
 * Ejemplo: "vende 3 cocas a juan" → { quantity: 3, product: "cocas", customer: "juan" }
 */
export function parseSaleMessage(text: string): {
  quantity: number;
  product: string;
  customer: string;
  isValid: boolean;
} {
  const lower = text.toLowerCase();

  // Patrones comunes
  const patterns = [
    /vende\s+(\d+)\s+([a-zA-Záéíóúñ\s]+?)\s+a\s+([a-zA-Záéíóúñ\s]+)$/i,
    /vender\s+(\d+)\s+([a-zA-Záéíóúñ\s]+?)\s+para\s+([a-zA-Záéíóúñ\s]+)$/i,
    /(\d+)\s+([a-zA-Záéíóúñ\s]+?)\s+(?:para|a)\s+([a-zA-Záéíóúñ\s]+)$/i,
  ];

  for (const pattern of patterns) {
    const match = pattern.exec(text);
    if (match) {
      return {
        quantity: parseInt(match[1], 10),
        product: match[2].trim(),
        customer: match[3].trim(),
        isValid: true
      };
    }
  }

  // Fallback: buscar números
  const numMatch = text.match(/\d+/);
  const quantity = numMatch ? parseInt(numMatch[0], 10) : 1;

  return {
    quantity,
    product: 'producto',
    customer: 'cliente',
    isValid: false
  };
}

/**
 * Extrae información de creación de producto
 */
export function parseProductCreation(text: string): {
  name: string;
  price: number;
  stock: number;
  category: string;
} {
  const lower = text.toLowerCase();

  // Extraer precio
  let price = 10.0;
  const priceMatch = text.match(/precio\s*[:=]?\s*\$?(\d+(?:\.\d+)?)/i);
  if (priceMatch) price = parseFloat(priceMatch[1]);

  // Extraer stock/cantidad
  let stock = 0;
  const stockMatch = text.match(/(\d+)\s*(?:unidades?|stock|existencia)/i);
  if (stockMatch) stock = parseInt(stockMatch[1], 10);

  // Extraer nombre
  let name = 'Producto';
  const nameMatch = text.match(/(?:crear|agregar|nuevo|añadir)\s+(?:producto\s+)?([a-zA-Záéíóúñ\s]+?)(?:\s+con|\s+precio|\s+stock|$)/i);
  if (nameMatch) name = nameMatch[1].trim();

  // Extraer categoría
  let category = 'General';
  const catMatch = text.match(/categor[íi]a\s+([a-zA-Záéíóúñ]+)/i);
  if (catMatch) category = catMatch[1];

  return { name, price, stock, category };
}

/**
 * Formatea fecha para mostrar
 */
export function formatDate(date: string | Date): string {
  const d = new Date(date);
  return d.toLocaleDateString('es-VE', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

/**
 * Formatea moneda
 */
export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('es-VE', {
    style: 'currency',
    currency: 'USD'
  }).format(amount);
}

/**
 * Trunca texto a una longitud máxima
 */
export function truncateText(text: string, maxLength: number = 50): string {
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength) + '...';
}