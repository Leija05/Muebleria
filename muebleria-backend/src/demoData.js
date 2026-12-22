function escXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function shapeArtwork(shape, accent) {
  if (shape === 'mesa') {
    return `
      <rect x="155" y="210" width="330" height="22" rx="6" fill="${accent}"/>
      <rect x="175" y="232" width="16" height="92" rx="3" fill="#2e2a27"/>
      <rect x="449" y="232" width="16" height="92" rx="3" fill="#2e2a27"/>
      <rect x="200" y="160" width="54" height="50" rx="8" fill="${accent}" opacity="0.72"/>
      <rect x="293" y="160" width="54" height="50" rx="8" fill="${accent}" opacity="0.72"/>
      <rect x="386" y="160" width="54" height="50" rx="8" fill="${accent}" opacity="0.72"/>
      <ellipse cx="320" cy="202" rx="32" ry="10" fill="#f8f5f0"/>`;
  }
  if (shape === 'cama') {
    return `
      <rect x="145" y="120" width="350" height="120" rx="14" fill="${accent}"/>
      <rect x="145" y="220" width="350" height="95" rx="12" fill="#f8f5f0" stroke="${accent}" stroke-width="4"/>
      <rect x="145" y="268" width="350" height="48" rx="8" fill="#d89b6e"/>
      <rect x="180" y="185" width="120" height="45" rx="10" fill="#ffffff" opacity="0.9"/>
      <rect x="340" y="185" width="120" height="45" rx="10" fill="#ffffff" opacity="0.9"/>`;
  }
  if (shape === 'escritorio') {
    return `
      <rect x="145" y="205" width="350" height="18" rx="5" fill="${accent}"/>
      <rect x="160" y="223" width="14" height="102" rx="3" fill="#2e2a27"/>
      <rect x="375" y="223" width="105" height="102" rx="6" fill="${accent}" opacity="0.88"/>
      <line x1="385" y1="257" x2="470" y2="257" stroke="#2e2a27" stroke-width="2"/>
      <line x1="385" y1="291" x2="470" y2="291" stroke="#2e2a27" stroke-width="2"/>
      <rect x="240" y="138" width="110" height="60" rx="6" fill="#2e2a27"/>`;
  }
  if (shape === 'estante') {
    return `
      <rect x="220" y="95" width="10" height="235" fill="#2e2a27"/>
      <rect x="410" y="95" width="10" height="235" fill="#2e2a27"/>
      <rect x="220" y="110" width="200" height="12" rx="3" fill="${accent}"/>
      <rect x="220" y="162" width="200" height="12" rx="3" fill="${accent}"/>
      <rect x="220" y="214" width="200" height="12" rx="3" fill="${accent}"/>
      <rect x="220" y="266" width="200" height="12" rx="3" fill="${accent}"/>
      <rect x="220" y="314" width="200" height="12" rx="3" fill="${accent}"/>
      <rect x="245" y="134" width="18" height="28" fill="#b4532a"/>
      <rect x="267" y="138" width="16" height="24" fill="#3b82f6"/>`;
  }
  if (shape === 'ropero') {
    return `
      <rect x="200" y="98" width="240" height="225" rx="10" fill="${accent}"/>
      <rect x="214" y="114" width="100" height="190" rx="4" fill="rgba(255,255,255,0.14)"/>
      <rect x="326" y="114" width="100" height="190" rx="4" fill="rgba(255,255,255,0.14)"/>
      <line x1="320" y1="104" x2="320" y2="320" stroke="#2e2a27" stroke-width="3"/>
      <rect x="304" y="195" width="6" height="32" rx="3" fill="#d4a373"/>
      <rect x="330" y="195" width="6" height="32" rx="3" fill="#d4a373"/>`;
  }
  if (shape === 'silla') {
    return `
      <rect x="215" y="135" width="210" height="120" rx="22" fill="${accent}"/>
      <rect x="195" y="190" width="44" height="105" rx="14" fill="${accent}" opacity="0.88"/>
      <rect x="401" y="190" width="44" height="105" rx="14" fill="${accent}" opacity="0.88"/>
      <rect x="235" y="230" width="170" height="65" rx="12" fill="rgba(255,255,255,0.2)"/>
      <rect x="220" y="295" width="16" height="30" rx="4" fill="#2e2a27"/>
      <rect x="404" y="295" width="16" height="30" rx="4" fill="#2e2a27"/>`;
  }
  // sofa default
  return `
    <rect x="135" y="160" width="370" height="150" rx="22" fill="${accent}"/>
    <rect x="165" y="125" width="310" height="80" rx="16" fill="${accent}" opacity="0.9"/>
    <rect x="175" y="215" width="90" height="58" rx="10" fill="rgba(255,255,255,0.24)"/>
    <rect x="275" y="215" width="90" height="58" rx="10" fill="rgba(255,255,255,0.24)"/>
    <rect x="375" y="215" width="90" height="58" rx="10" fill="rgba(255,255,255,0.24)"/>
    <rect x="160" y="305" width="16" height="32" rx="4" fill="#2e2a27"/>
    <rect x="464" y="305" width="16" height="32" rx="4" fill="#2e2a27"/>`;
}

function makeFurniturePhotoDataUrl(title, subtitle, accent, bg, shape) {
  const safeTitle = escXml(title);
  const safeSub = escXml(subtitle);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="440" viewBox="0 0 640 440">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bg}"/>
        <stop offset="100%" stop-color="#e9dfd2"/>
      </linearGradient>
    </defs>
    <rect width="640" height="440" fill="url(#g)"/>
    <ellipse cx="320" cy="342" rx="220" ry="30" fill="rgba(40,30,24,0.14)"/>
    ${shapeArtwork(shape, accent)}
    <rect x="28" y="24" width="230" height="36" rx="18" fill="rgba(255,255,255,0.94)"/>
    <text x="143" y="47" font-family="Inter, Arial, sans-serif" font-size="14" font-weight="700" fill="#1c1a18" text-anchor="middle">${safeTitle}</text>
    <text x="320" y="406" font-family="Inter, Arial, sans-serif" font-size="15" font-weight="600" fill="#525252" text-anchor="middle">${safeSub}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const DEMO_PRODUCTS = [
  {
    sku: 'SAL-AUR-01',
    name: 'Sofá Modular Aurora 3P',
    model: 'Aurora L',
    color: 'Beige Lino',
    size: '230 × 95 × 85 cm',
    category: 'sala',
    shape_3d: 'sofa',
    width_cm: 230,
    height_cm: 85,
    depth_cm: 95,
    material: 'Lino Europeo + Pino Estufado',
    color_hex: '#c8b8a2',
    image_url: makeFurniturePhotoDataUrl('Sofá Aurora 3P', 'Lino Europeo · 230 × 85 × 95 cm', '#c8b8a2', '#f7f2eb', 'sofa'),
    zone: 'Piso A · Salas',
    cost: 7800,
    price_cash: 13900,
    price_credit: 15900,
    min_stock: 3,
    stock: 6,
  },
  {
    sku: 'COM-ROB-06',
    name: 'Comedor Roble 6 Sillas',
    model: 'Verona 6P',
    color: 'Roble Natural',
    size: '180 × 100 × 76 cm',
    category: 'comedor',
    shape_3d: 'mesa',
    width_cm: 180,
    height_cm: 76,
    depth_cm: 100,
    material: 'Madera Sólida de Roble',
    color_hex: '#a66b3c',
    image_url: makeFurniturePhotoDataUrl('Comedor Verona 6P', 'Roble Sólido · 180 × 76 × 100 cm', '#a66b3c', '#f8f1e7', 'mesa'),
    zone: 'Piso B · Comedores',
    cost: 9200,
    price_cash: 16500,
    price_credit: 18900,
    min_stock: 2,
    stock: 4,
  },
  {
    sku: 'REC-KIN-01',
    name: 'Cama King Size Toscana',
    model: 'Toscana',
    color: 'Nogal Oscuro',
    size: '205 × 210 × 125 cm',
    category: 'recamara',
    shape_3d: 'cama',
    width_cm: 205,
    height_cm: 125,
    depth_cm: 210,
    material: 'Encino + Tapiz Bouclé',
    color_hex: '#6d4c3d',
    image_url: makeFurniturePhotoDataUrl('Cama King Toscana', 'Encino + Bouclé · 205 × 125 × 210 cm', '#6d4c3d', '#f5eee6', 'cama'),
    zone: 'Piso C · Recámaras',
    cost: 8500,
    price_cash: 14800,
    price_credit: 16900,
    min_stock: 2,
    stock: 3,
  },
  {
    sku: 'OFI-EJE-01',
    name: 'Escritorio Ejecutivo Loft',
    model: 'Loft Pro',
    color: 'Parota / Negro',
    size: '160 × 75 × 76 cm',
    category: 'oficina',
    shape_3d: 'escritorio',
    width_cm: 160,
    height_cm: 76,
    depth_cm: 75,
    material: 'Parota + Acero Mate',
    color_hex: '#7c5338',
    image_url: makeFurniturePhotoDataUrl('Escritorio Loft Pro', 'Parota + Acero · 160 × 76 × 75 cm', '#7c5338', '#f4efe8', 'escritorio'),
    zone: 'Piso D · Oficina',
    cost: 3900,
    price_cash: 6900,
    price_credit: 7900,
    min_stock: 4,
    stock: 7,
  },
  {
    sku: 'ALM-EST-01',
    name: 'Librero Industrial 5 Niveles',
    model: 'Nórdico',
    color: 'Roble / Grafito',
    size: '100 × 38 × 190 cm',
    category: 'almacenamiento',
    shape_3d: 'estante',
    width_cm: 100,
    height_cm: 190,
    depth_cm: 38,
    material: 'Melamina Texturizada + Acero',
    color_hex: '#9a714d',
    image_url: makeFurniturePhotoDataUrl('Librero Nórdico 5N', 'Acero Mate · 100 × 190 × 38 cm', '#9a714d', '#f6f1ea', 'estante'),
    zone: 'Piso D · Oficina',
    cost: 2400,
    price_cash: 4500,
    price_credit: 5200,
    min_stock: 5,
    stock: 3,
  },
  {
    sku: 'SAL-SIL-02',
    name: 'Sillón Reclinable Confort',
    model: 'Relax',
    color: 'Terracota',
    size: '92 × 96 × 102 cm',
    category: 'sala',
    shape_3d: 'silla',
    width_cm: 92,
    height_cm: 102,
    depth_cm: 96,
    material: 'Microfibra Antimanchas',
    color_hex: '#b4532a',
    image_url: makeFurniturePhotoDataUrl('Sillón Relax', 'Microfibra Terracota · 92 × 102 × 96 cm', '#b4532a', '#fdf3ee', 'silla'),
    zone: 'Piso A · Salas',
    cost: 4600,
    price_cash: 8400,
    price_credit: 9600,
    min_stock: 3,
    stock: 5,
  },
  {
    sku: 'REC-ROP-01',
    name: 'Ropero Verona 2 Puertas',
    model: 'Verona Closet',
    color: 'Nogal Clásico',
    size: '140 × 58 × 200 cm',
    category: 'recamara',
    shape_3d: 'ropero',
    width_cm: 140,
    height_cm: 200,
    depth_cm: 58,
    material: 'MDF Enchapado en Nogal',
    color_hex: '#5c4033',
    image_url: makeFurniturePhotoDataUrl('Ropero Verona 2P', 'Nogal Enchapado · 140 × 200 × 58 cm', '#5c4033', '#f4ede5', 'ropero'),
    zone: 'Piso C · Recámaras',
    cost: 6100,
    price_cash: 11200,
    price_credit: 12900,
    min_stock: 2,
    stock: 2,
  },
  {
    sku: 'COM-MES-02',
    name: 'Mesa de Centro Minimal',
    model: 'Kanso',
    color: 'Gris Pizarra',
    size: '120 × 65 × 45 cm',
    category: 'sala',
    shape_3d: 'mesa',
    width_cm: 120,
    height_cm: 45,
    depth_cm: 65,
    material: 'Fresno Lacado Mate',
    color_hex: '#475569',
    image_url: makeFurniturePhotoDataUrl('Mesa Kanso', 'Fresno Lacado · 120 × 45 × 65 cm', '#475569', '#f1f3f5', 'mesa'),
    zone: 'Piso A · Salas',
    cost: 1950,
    price_cash: 3600,
    price_credit: 4200,
    min_stock: 4,
    stock: 8,
  },
];

export const DEMO_CUSTOMERS = [
  {
    name: 'Sofía Mendoza Ruiz',
    phone: '8671234501',
    address: 'Calle Guerrero #412',
    neighborhood: 'Centro',
    city: 'Nuevo Laredo',
    references_text: 'Frente a plaza Hidalgo, portón café',
    id_checked: true,
    credit_approved: true,
    credit_limit: 45000,
  },
  {
    name: 'Roberto Garza Villarreal',
    phone: '8671234502',
    address: 'Av. Reforma #1890',
    neighborhood: 'Jardín',
    city: 'Nuevo Laredo',
    references_text: 'Casa blanca de dos pisos',
    id_checked: true,
    credit_approved: true,
    credit_limit: 30000,
  },
  {
    name: 'Valeria Torres Peña',
    phone: '8671234503',
    address: 'Paseo Colón #720',
    neighborhood: 'Madero',
    city: 'Nuevo Laredo',
    references_text: 'Entre Reynosa y Campeche',
    id_checked: false,
    credit_approved: false,
    credit_limit: 0,
  },
  {
    name: 'Luis Fernando Cantú',
    phone: '8671234504',
    address: 'Calle Bolívar #910',
    neighborhood: 'Victoria',
    city: 'Nuevo Laredo',
    references_text: 'Esquina con Av. Álvaro Obregón',
    id_checked: true,
    credit_approved: true,
    credit_limit: 60000,
  },
];
