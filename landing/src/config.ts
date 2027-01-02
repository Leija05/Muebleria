export const contactEmail = 'leijahector5@gmail.com';
export const contactPhone = '8674718298';
export const contactWhatsApp = '528674718298';

export const brand = {
  name: 'Mobiko',
  subtitle: 'Sistema para mueblerías',
  logo: '/mobiko-mark.svg',
} as const;

export const images = {
  hero: '/images/hero.jpg',
  showroom: '/images/showroom.jpg',
  detalle: '/images/detalle.jpg',
} as const;

export const implementation = 7500;
export const monthlyRent = 4597;
export const quarterDiscount = 2000;
export const yearDiscount = 3500;
export const extraComputerPrice = 1800;

export const formatMoney = (amount: number) => `$${amount.toLocaleString('es-MX')} MXN`;

export const basePrices = [
  { label: 'Implementación', value: implementation, detail: 'Pago único al iniciar' },
  { label: 'Renta mensual', value: monthlyRent, detail: 'Sistema + backend y base de datos en la nube' },
] as const;

export const implementationIncludes = [
  { title: 'Instalación completa', detail: 'Configuración en computadoras de tienda, escritorio Windows y app móvil.' },
  { title: 'Backend y base de datos en la nube', detail: 'Servidor dedicado y base de datos respaldada incluidos para sincronizar tus sucursales al instante.' },
  { title: 'Adaptar catálogo a la app', detail: 'Carga de tus muebles, precios de contado/crédito y modelos 3D listos.' },
  { title: 'Tu logotipo y marca', detail: 'Integración del logotipo de tu mueblería en pantallas, tickets y PDFs.' },
  { title: 'Clientes y usuarios', detail: 'Registro inicial de clientes, saldos y cuentas por rol para tu equipo.' },
  { title: 'Capacitación y 2 meses gratis', detail: 'Capacitación por puesto más soporte y cambios en la app gratis los primeros 2 meses.' },
] as const;

export const plans = [
  {
    id: 'trial',
    name: 'Prueba gratuita 7 días',
    total: 0,
    includes: 'Demo guiada · 7 días · 1 PC + 1 móvil',
    detail: 'Prueba en tienda sin costo (1 activación por equipo)',
    saving: 0,
    featured: false,
  },
  {
    id: 'mes',
    name: 'Primer mes',
    total: implementation + monthlyRent,
    includes: 'Implementación y 1 renta',
    detail: 'Arranque inmediato',
    saving: 0,
    featured: false,
  },
  {
    id: 'trimestre',
    name: 'Primer trimestre',
    total: implementation + monthlyRent * 3 - quarterDiscount,
    includes: 'Implementación y 3 rentas',
    detail: '3 meses con $2,000 de descuento',
    saving: quarterDiscount,
    featured: false,
  },
  {
    id: 'anio',
    name: 'Primer año',
    total: implementation + monthlyRent * 12 - yearDiscount,
    includes: 'Implementación y 12 rentas',
    detail: 'Precio fijo durante todo el año',
    saving: yearDiscount,
    featured: true,
  },
] as const;

export const simProducts = [
  { id: 1, name: 'Sala 3 plazas', price: 12400 },
  { id: 2, name: 'Mesa de comedor', price: 8600 },
  { id: 3, name: 'Ropero 4 puertas', price: 9800 },
] as const;

export const simPlans = [
  { id: 'mensual', label: 'Mensual', payments: 12 },
  { id: 'quincenal', label: 'Quincenal', payments: 24 },
  { id: 'semanal', label: 'Semanal', payments: 48 },
] as const;

export const highlights = [
  { value: '104', label: 'Abonos por venta a crédito' },
  { value: 'TODO', label: 'Todo tu personal usa el sistema' },
  { value: '3D', label: 'Muestra y vende cada espacio' },
  { value: 'GPS', label: 'Entregas con firma y foto' },
] as const;

export const pillars = [
  {
    eyebrow: 'Crédito que se cuida solo',
    title: 'Vende a crédito con la seguridad de saber quién paga y cuánto debe.',
    text: 'Cotiza, aparta la existencia y ofrece plazos con límite y score de crédito. Cada abono y cada saldo quedan al día.',
    image: images.showroom,
    alt: 'Sala moderna con sofá curvo y acabados de madera',
    chip: 'Score de crédito · Hasta 104 abonos',
    className: 'pillar-photo-left',
  },
  {
    eyebrow: 'Cobranza y caja al día',
    title: 'Cobra con claridad y cierra tu caja al día.',
    text: 'Cartera con antigüedad, pagos reportados desde la entrega y corte diario por efectivo, tarjeta y transferencia.',
    image: images.detalle,
    alt: 'Sala luminosa con sofá de tapicería clara y cojines',
    chip: 'Firma · GPS · Foto de entrega',
    className: 'pillar-photo-right',
  },
] as const;

export const journey = [
  { number: '01', title: 'Cotización', role: 'Vendedor', text: 'Muebles, enganche y forma de pago.' },
  { number: '02', title: 'Apartado', role: 'Bodega', text: 'Existencia reservada al confirmar.' },
  { number: '03', title: 'Entrega', role: 'Repartidor', text: 'Ruta confirmada desde la app.' },
  { number: '04', title: 'Abono', role: 'Cobrador', text: 'Pago captado y saldo actualizado.' },
] as const;

export const screens = [
  {
    name: 'Web',
    where: 'En la tienda y la oficina',
    text: 'Ventas, cobranza, caja, reportes, documentos imprimibles y showroom 3D.',
  },
  {
    name: 'App móvil',
    where: 'En la calle y en la sala',
    text: 'Rutas con GPS, firma del cliente, cobros a domicilio, saldos y foto a 3D.',
  },
  {
    name: 'Escritorio Windows',
    where: 'En tu negocio',
    text: 'Aplicación de escritorio con acceso directo, impresión PDF y actualizaciones automáticas.',
  },
] as const;

export const extras = [
  {
    title: 'Backend y base de datos en la nube',
    text: 'Tu operación siempre en línea: servidor backend y base de datos administrados con respaldos automáticos, sin comprar servidores ni pagar mantenimiento aparte.',
  },
  {
    title: 'Showroom 3D e IA',
    text: 'Convierte una foto del mueble en modelo 3D, arma el espacio con el cliente y cotiza desde el simulador.',
  },
  {
    title: 'Documentos PDF originales',
    text: 'Nota de venta, solicitud de crédito, pagaré, recibo y etiquetas imprimibles con tu logotipo.',
  },
] as const;

export const startSteps = [
  { title: 'Instalamos y cargamos tu catálogo', text: 'Adaptamos productos, logotipo, clientes y usuarios.' },
  { title: 'Capacitamos a todo tu equipo', text: 'Práctica en vivo con ventas, cobranza, crédito y entregas.' },
  { title: '2 meses de soporte y cambios gratis', text: 'Acompañamiento directo y ajustes a la app sin costo inicial.' },
] as const;

export const faqs = [
  {
    q: '¿Cómo empiezo a usarlo?',
    a: 'Ajustamos usuarios y catálogo contigo, probamos tus flujos con datos de ejemplo y arrancamos con capacitación por puesto.',
  },
  {
    q: '¿Quiénes pueden usarlo?',
    a: 'Vendedor, cobrador, bodega, repartidor y administrador, cada uno con sus herramientas en web, celular o escritorio.',
  },
  {
    q: '¿Qué pasa con la información de mi mueblería?',
    a: 'Tus datos son de tu negocio. Puedes pedir una copia cuando la necesites y usar el sistema mientras la renta esté vigente.',
  },
  {
    q: '¿Cómo se paga?',
    a: 'La implementación se paga antes de iniciar y el plazo elegido por adelantado. Precios en pesos mexicanos; el IVA se define en la cotización y el contrato.',
  },
  {
    q: '¿Cómo funciona la licencia por computadora y dispositivos móviles?',
    a: 'Al abrir el sistema por primera vez se muestra el código único de tu computadora. Con él se genera un token NF1 vinculado a tus computadoras y celulares autorizados (de 1 a 200 equipos), con avisos automáticos 7 días antes de vencer.',
  },
] as const;

export const conditions = [
  'Tus datos son de tu mueblería. Puedes pedir una copia cuando la necesites.',
  'Usas el sistema mientras la licencia esté vigente, con aviso una semana antes del vencimiento.',
  'Cada licencia NF1 cubre las computadoras (1–200) y dispositivos móviles (1–200) incluidos en tu cotización.',
  'Implementación y plazos se pagan por adelantado.',
] as const;

export const navLinks = [
  { label: 'Por qué Mobiko', href: '#por-que' },
  { label: 'Recorrido', href: '#recorrido' },
  { label: 'Inversión', href: '#inversion' },
  { label: 'Preguntas', href: '#preguntas' },
] as const;
