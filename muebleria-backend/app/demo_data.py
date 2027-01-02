from __future__ import annotations

from urllib.parse import quote


def _esc_xml(text: str) -> str:
    return (
        str(text)
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
    )


def _shape_artwork(shape: str, accent: str) -> str:
    if shape == "mesa":
        return f"""
      <rect x="155" y="210" width="330" height="22" rx="6" fill="{accent}"/>
      <rect x="175" y="232" width="16" height="92" rx="3" fill="#2e2a27"/>
      <rect x="449" y="232" width="16" height="92" rx="3" fill="#2e2a27"/>
      <rect x="200" y="160" width="54" height="50" rx="8" fill="{accent}" opacity="0.72"/>
      <rect x="293" y="160" width="54" height="50" rx="8" fill="{accent}" opacity="0.72"/>
      <rect x="386" y="160" width="54" height="50" rx="8" fill="{accent}" opacity="0.72"/>
      <ellipse cx="320" cy="202" rx="32" ry="10" fill="#f8f5f0"/>"""
    if shape == "cama":
        return f"""
      <rect x="115" y="96" width="55" height="205" rx="6" fill="#6b4730"/>
      <rect x="470" y="96" width="55" height="205" rx="6" fill="#6b4730"/>
      <rect x="170" y="108" width="300" height="126" rx="10" fill="{accent}"/>
      <rect x="170" y="218" width="300" height="96" rx="12" fill="#2d4d34" stroke="{accent}" stroke-width="4"/>
      <rect x="195" y="178" width="90" height="42" rx="8" fill="#8bc48a"/>
      <rect x="355" y="178" width="90" height="42" rx="8" fill="#8bc48a"/>
      <rect x="185" y="294" width="270" height="44" rx="10" fill="{accent}" stroke="#6b4730" stroke-width="4"/>"""
    if shape == "escritorio":
        return f"""
      <rect x="145" y="205" width="350" height="18" rx="5" fill="{accent}"/>
      <rect x="160" y="223" width="14" height="102" rx="3" fill="#2e2a27"/>
      <rect x="375" y="223" width="105" height="102" rx="6" fill="{accent}" opacity="0.88"/>
      <line x1="385" y1="257" x2="470" y2="257" stroke="#2e2a27" stroke-width="2"/>
      <line x1="385" y1="291" x2="470" y2="291" stroke="#2e2a27" stroke-width="2"/>
      <rect x="240" y="138" width="110" height="60" rx="6" fill="#2e2a27"/>"""
    if shape == "estante":
        return f"""
      <rect x="220" y="95" width="10" height="235" fill="#2e2a27"/>
      <rect x="410" y="95" width="10" height="235" fill="#2e2a27"/>
      <rect x="220" y="110" width="200" height="12" rx="3" fill="{accent}"/>
      <rect x="220" y="162" width="200" height="12" rx="3" fill="{accent}"/>
      <rect x="220" y="214" width="200" height="12" rx="3" fill="{accent}"/>
      <rect x="220" y="266" width="200" height="12" rx="3" fill="{accent}"/>
      <rect x="220" y="314" width="200" height="12" rx="3" fill="{accent}"/>"""
    if shape in ("ropero", "comoda"):
        return f"""
      <rect x="190" y="102" width="260" height="220" rx="10" fill="{accent}"/>
      <line x1="205" y1="158" x2="435" y2="158" stroke="#2e2a27" stroke-width="2"/>
      <line x1="205" y1="212" x2="435" y2="212" stroke="#2e2a27" stroke-width="2"/>
      <line x1="205" y1="266" x2="435" y2="266" stroke="#2e2a27" stroke-width="2"/>
      <rect x="295" y="124" width="50" height="6" rx="3" fill="#2e2a27"/>
      <rect x="295" y="178" width="50" height="6" rx="3" fill="#2e2a27"/>
      <rect x="295" y="234" width="50" height="6" rx="3" fill="#2e2a27"/>"""
    if shape == "silla":
        return f"""
      <rect x="215" y="135" width="210" height="120" rx="22" fill="{accent}"/>
      <rect x="195" y="190" width="44" height="105" rx="14" fill="{accent}" opacity="0.88"/>
      <rect x="401" y="190" width="44" height="105" rx="14" fill="{accent}" opacity="0.88"/>
      <rect x="235" y="230" width="170" height="65" rx="12" fill="rgba(255,255,255,0.2)"/>
      <rect x="220" y="295" width="16" height="30" rx="4" fill="#2e2a27"/>
      <rect x="404" y="295" width="16" height="30" rx="4" fill="#2e2a27"/>"""
    return f"""
    <rect x="135" y="160" width="370" height="150" rx="22" fill="{accent}"/>
    <rect x="165" y="125" width="310" height="80" rx="16" fill="{accent}" opacity="0.9"/>
    <rect x="175" y="215" width="90" height="58" rx="10" fill="rgba(255,255,255,0.24)"/>
    <rect x="275" y="215" width="90" height="58" rx="10" fill="rgba(255,255,255,0.24)"/>
    <rect x="375" y="215" width="90" height="58" rx="10" fill="rgba(255,255,255,0.24)"/>
    <rect x="160" y="305" width="16" height="32" rx="4" fill="#2e2a27"/>
    <rect x="464" y="305" width="16" height="32" rx="4" fill="#2e2a27"/>"""


def make_furniture_photo_data_url(title: str, subtitle: str, accent: str, bg: str, shape: str) -> str:
    safe_title = _esc_xml(title)
    safe_sub = _esc_xml(subtitle)
    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" width="640" height="440" viewBox="0 0 640 440">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="{bg}"/>
        <stop offset="100%" stop-color="#e9dfd2"/>
      </linearGradient>
    </defs>
    <rect width="640" height="440" fill="url(#g)"/>
    <ellipse cx="320" cy="342" rx="220" ry="30" fill="rgba(40,30,24,0.14)"/>
    {_shape_artwork(shape, accent)}
    <rect x="28" y="24" width="250" height="36" rx="18" fill="rgba(255,255,255,0.94)"/>
    <text x="153" y="47" font-family="Inter, Arial, sans-serif" font-size="14" font-weight="700" fill="#1c1a18" text-anchor="middle">{safe_title}</text>
    <text x="320" y="406" font-family="Inter, Arial, sans-serif" font-size="15" font-weight="600" fill="#525252" text-anchor="middle">{safe_sub}</text>
  </svg>"""
    return f"data:image/svg+xml;utf8,{quote(svg)}"


DEMO_PRODUCTS = [
    {
        "sku": "SAL-AUR-01",
        "name": "Sofá Modular Aurora 3P",
        "model": "Aurora L",
        "color": "Beige Lino",
        "size": "230 × 95 × 85 cm",
        "category": "sala",
        "shape_3d": "sofa",
        "width_cm": 230,
        "height_cm": 85,
        "depth_cm": 95,
        "material": "Lino Europeo + Pino Estufado",
        "color_hex": "#c8b8a2",
        "image_url": make_furniture_photo_data_url("Sofá Aurora 3P", "Lino Europeo · 230 × 85 × 95 cm", "#c8b8a2", "#f7f2eb", "sofa"),
        "zone": "Piso A · Salas",
        "cost": 7800,
        "price_cash": 13900,
        "price_credit": 15900,
        "min_stock": 3,
        "stock": 6,
    },
    {
        "sku": "COM-ROB-06",
        "name": "Comedor Roble 6 Sillas",
        "model": "Verona 6P",
        "color": "Roble Natural",
        "size": "180 × 100 × 76 cm",
        "category": "comedor",
        "shape_3d": "mesa",
        "width_cm": 180,
        "height_cm": 76,
        "depth_cm": 100,
        "material": "Madera Sólida de Roble",
        "color_hex": "#a66b3c",
        "image_url": make_furniture_photo_data_url("Comedor Verona 6P", "Roble Sólido · 180 × 76 × 100 cm", "#a66b3c", "#f8f1e7", "mesa"),
        "zone": "Piso B · Comedores",
        "cost": 9200,
        "price_cash": 16500,
        "price_credit": 18900,
        "min_stock": 2,
        "stock": 4,
    },
    {
        "sku": "REC-KIN-01",
        "name": "Recámara King Toscana + Burós y Banca",
        "model": "Toscana Suite",
        "color": "Lino Arena / Nogal / Verde",
        "size": "285 × 260 × 185 cm",
        "category": "recamara",
        "shape_3d": "cama-matrimonial",
        "width_cm": 285,
        "height_cm": 185,
        "depth_cm": 260,
        "material": "Nogal + Lino Texturizado",
        "color_hex": "#cfc5b8",
        "image_url": make_furniture_photo_data_url("Recámara Toscana Suite", "Nogal + Lino · 285 × 185 × 260 cm", "#cfc5b8", "#f5eee6", "cama"),
        "zone": "Piso C · Recámaras",
        "cost": 12400,
        "price_cash": 21800,
        "price_credit": 24900,
        "min_stock": 2,
        "stock": 4,
    },
    {
        "sku": "REC-COM-02",
        "name": "Cómoda Nogal 5 Cajones",
        "model": "Milán Nogal",
        "color": "Nogal Americano",
        "size": "100 × 48 × 122 cm",
        "category": "recamara",
        "shape_3d": "comoda",
        "width_cm": 100,
        "height_cm": 122,
        "depth_cm": 48,
        "material": "Madera Enchapada Nogal",
        "color_hex": "#6b4730",
        "image_url": make_furniture_photo_data_url("Cómoda Milán 5C", "Nogal · 100 × 122 × 48 cm", "#6b4730", "#f4ede5", "comoda"),
        "zone": "Piso C · Recámaras",
        "cost": 4100,
        "price_cash": 7400,
        "price_credit": 8600,
        "min_stock": 2,
        "stock": 5,
    },
    {
        "sku": "OFI-EJE-01",
        "name": "Escritorio Ejecutivo Loft",
        "model": "Loft Pro",
        "color": "Parota / Negro",
        "size": "160 × 75 × 76 cm",
        "category": "oficina",
        "shape_3d": "escritorio",
        "width_cm": 160,
        "height_cm": 76,
        "depth_cm": 75,
        "material": "Parota + Acero Mate",
        "color_hex": "#7c5338",
        "image_url": make_furniture_photo_data_url("Escritorio Loft Pro", "Parota + Acero · 160 × 76 × 75 cm", "#7c5338", "#f4efe8", "escritorio"),
        "zone": "Piso D · Oficina",
        "cost": 3900,
        "price_cash": 6900,
        "price_credit": 7900,
        "min_stock": 4,
        "stock": 7,
    },
    {
        "sku": "ALM-EST-01",
        "name": "Librero Industrial 5 Niveles",
        "model": "Nórdico",
        "color": "Roble / Grafito",
        "size": "100 × 38 × 190 cm",
        "category": "almacenamiento",
        "shape_3d": "estante",
        "width_cm": 100,
        "height_cm": 190,
        "depth_cm": 38,
        "material": "Melamina Texturizada + Acero",
        "color_hex": "#9a714d",
        "image_url": make_furniture_photo_data_url("Librero Nórdico 5N", "Acero Mate · 100 × 190 × 38 cm", "#9a714d", "#f6f1ea", "estante"),
        "zone": "Piso D · Oficina",
        "cost": 2400,
        "price_cash": 4500,
        "price_credit": 5200,
        "min_stock": 5,
        "stock": 3,
    },
    {
        "sku": "SAL-SIL-02",
        "name": "Sillón Reclinable Confort",
        "model": "Relax",
        "color": "Terracota",
        "size": "92 × 96 × 102 cm",
        "category": "sala",
        "shape_3d": "silla",
        "width_cm": 92,
        "height_cm": 102,
        "depth_cm": 96,
        "material": "Microfibra Antimanchas",
        "color_hex": "#b4532a",
        "image_url": make_furniture_photo_data_url("Sillón Relax", "Microfibra Terracota · 92 × 102 × 96 cm", "#b4532a", "#fdf3ee", "silla"),
        "zone": "Piso A · Salas",
        "cost": 4600,
        "price_cash": 8400,
        "price_credit": 9600,
        "min_stock": 3,
        "stock": 5,
    },
    {
        "sku": "REC-ROP-01",
        "name": "Ropero Verona 2 Puertas",
        "model": "Verona Closet",
        "color": "Nogal Clásico",
        "size": "140 × 58 × 200 cm",
        "category": "recamara",
        "shape_3d": "ropero",
        "width_cm": 140,
        "height_cm": 200,
        "depth_cm": 58,
        "material": "MDF Enchapado en Nogal",
        "color_hex": "#5c4033",
        "image_url": make_furniture_photo_data_url("Ropero Verona 2P", "Nogal Enchapado · 140 × 200 × 58 cm", "#5c4033", "#f4ede5", "ropero"),
        "zone": "Piso C · Recámaras",
        "cost": 6100,
        "price_cash": 11200,
        "price_credit": 12900,
        "min_stock": 2,
        "stock": 2,
    },
    {
        "sku": "COM-MES-02",
        "name": "Mesa de Centro Minimal",
        "model": "Kanso",
        "color": "Gris Pizarra",
        "size": "120 × 65 × 45 cm",
        "category": "sala",
        "shape_3d": "mesa",
        "width_cm": 120,
        "height_cm": 45,
        "depth_cm": 65,
        "material": "Fresno Lacado Mate",
        "color_hex": "#475569",
        "image_url": make_furniture_photo_data_url("Mesa Kanso", "Fresno Lacado · 120 × 45 × 65 cm", "#475569", "#f1f3f5", "mesa"),
        "zone": "Piso A · Salas",
        "cost": 1950,
        "price_cash": 3600,
        "price_credit": 4200,
        "min_stock": 4,
        "stock": 8,
    },
    {
        "sku": "REC-BAN-01",
        "name": "Banca Baúl Piecera Verona",
        "model": "Toscana Baúl",
        "color": "Lino Arena / Nogal",
        "size": "140 × 46 × 48 cm",
        "category": "recamara",
        "shape_3d": "ottomano",
        "width_cm": 140,
        "height_cm": 48,
        "depth_cm": 46,
        "material": "Lino + Laterales Nogal",
        "color_hex": "#d6ccbe",
        "image_url": make_furniture_photo_data_url("Banca Piecera Verona", "Lino + Nogal · 140 × 48 × 46 cm", "#d6ccbe", "#f5eee6", "silla"),
        "zone": "Piso C · Recámaras",
        "cost": 2100,
        "price_cash": 3950,
        "price_credit": 4500,
        "min_stock": 3,
        "stock": 6,
    },
]

DEMO_CUSTOMERS = [
    {
        "name": "Sofía Mendoza Ruiz",
        "phone": "8671234501",
        "email": "sofia.mendoza@correo.mx",
        "address": "Av. Vicente Guerrero #412",
        "neighborhood": "Sector Centro",
        "city": "Nuevo Laredo, Tamps.",
        "lat": 27.489482,
        "lng": -99.507534,
        "location_source": "verificada",
        "housing_type": "Propia",
        "marital_status": "Casada",
        "occupation": "Contadora",
        "employer_name": "Despacho Frontera Sur",
        "work_address": "Av. Guerrero #810, Centro, Nuevo Laredo",
        "work_phone": "8677121100",
        "job_position": "Contadora General",
        "net_monthly_salary": "28500",
        "spouse_name": "Alejandro Garza Treviño",
        "spouse_phone": "8671987701",
        "spouse_occupation": "Agente Aduanal",
        "personal_refs": [
            {"name": "Patricia Ruiz", "address": "Calle Héroe de Nacataz #512, Centro", "phone": "8671112201", "relation": "Madre"},
            {"name": "Claudia Mendoza", "address": "Calle Pino Suárez #904, Victoria", "phone": "8671112202", "relation": "Hermana"},
        ],
        "commercial_refs": [
            {"company": "Ferretería del Norte", "client_time": "3 años", "active_account": "Sí", "paid_account": "No", "authorized_amount": "25000"},
        ],
        "references_text": "Frente a Plaza Hidalgo, portón café",
        "id_checked": True,
        "credit_approved": True,
        "credit_limit": 55000,
    },
    {
        "name": "Roberto Garza Villarreal",
        "phone": "8671234502",
        "email": "roberto.garza@correo.mx",
        "address": "Av. Reforma #1890",
        "neighborhood": "Jardín",
        "city": "Nuevo Laredo, Tamps.",
        "lat": 27.462036,
        "lng": -99.511999,
        "location_source": "verificada",
        "housing_type": "Propia",
        "marital_status": "Casado",
        "occupation": "Supervisor Logístico",
        "employer_name": "Transportes Bravo Laredo",
        "work_address": "Blvd. Colosio Km 4, Nuevo Laredo",
        "work_phone": "8677145500",
        "job_position": "Coordinador de Tráfico",
        "net_monthly_salary": "24000",
        "personal_refs": [
            {"name": "Eduardo Garza", "address": "Av. Reforma #2104, Jardín", "phone": "8672223301", "relation": "Hermano"},
        ],
        "commercial_refs": [
            {"company": "Llantas y Servicios Tamaulipas", "client_time": "2 años", "active_account": "No", "paid_account": "Sí", "authorized_amount": "18000"},
        ],
        "references_text": "Casa blanca de dos pisos frente a parque",
        "id_checked": True,
        "credit_approved": True,
        "credit_limit": 42000,
    },
    {
        "name": "Valeria Torres Peña",
        "phone": "8671234503",
        "email": "valeria.torres@correo.mx",
        "address": "Paseo Colón #720",
        "neighborhood": "Madero",
        "city": "Nuevo Laredo, Tamps.",
        "lat": 27.463761,
        "lng": -99.488617,
        "location_source": "verificada",
        "housing_type": "Renta",
        "landlord_name": "Sra. Marta Benavides",
        "landlord_rent_years": "2 años",
        "landlord_rent_amount": "7500",
        "landlord_phone": "8677158899",
        "marital_status": "Soltera",
        "occupation": "Diseñadora",
        "employer_name": "Estudio Colón",
        "net_monthly_salary": "18500",
        "references_text": "Entre Reynosa y Campeche, casa beige",
        "id_checked": False,
        "credit_approved": False,
        "credit_limit": 0,
    },
    {
        "name": "Luis Fernando Cantú",
        "phone": "8671234504",
        "email": "luis.cantu@correo.mx",
        "address": "Calle Simón Bolívar #910",
        "neighborhood": "Palacios",
        "city": "Nuevo Laredo, Tamps.",
        "lat": 27.484670,
        "lng": -99.536411,
        "location_source": "verificada",
        "housing_type": "Propia",
        "marital_status": "Casado",
        "occupation": "Comerciante",
        "employer_name": "Abarrotes Cantú",
        "net_monthly_salary": "32000",
        "references_text": "Esquina con Av. Álvaro Obregón",
        "id_checked": True,
        "credit_approved": True,
        "credit_limit": 65000,
    },
    {
        "name": "Elena Castillo Domínguez",
        "phone": "8671234505",
        "email": "elena.castillo@correo.mx",
        "address": "Av. César López de Lara #3340",
        "neighborhood": "Jardín",
        "city": "Nuevo Laredo, Tamps.",
        "lat": 27.469239,
        "lng": -99.517468,
        "location_source": "verificada",
        "housing_type": "Propia",
        "marital_status": "Soltera",
        "occupation": "Enfermera",
        "employer_name": "Clínica San José",
        "net_monthly_salary": "21000",
        "references_text": "Portón negro, junto a farmacia",
        "id_checked": True,
        "credit_approved": True,
        "credit_limit": 30000,
    },
    {
        "name": "Marco Antonio Treviño",
        "phone": "8671234506",
        "email": "marco.trevino@correo.mx",
        "address": "Calle Campeche #1105",
        "neighborhood": "Guerrero",
        "city": "Nuevo Laredo, Tamps.",
        "lat": 27.470275,
        "lng": -99.504311,
        "location_source": "verificada",
        "housing_type": "Otro",
        "marital_status": "Soltero",
        "occupation": "Técnico Eléctrico",
        "employer_name": "Instalaciones del Bravo",
        "net_monthly_salary": "16500",
        "references_text": "Segunda planta con barandal blanco",
        "id_checked": True,
        "credit_approved": False,
        "credit_limit": 0,
    },
    {
        "name": "Diana Elizabeth Morales",
        "phone": "8671234507",
        "email": "diana.morales@correo.mx",
        "address": "Av. Luis Donaldo Colosio #215",
        "neighborhood": "Luis Donaldo Colosio",
        "city": "Nuevo Laredo, Tamps.",
        "lat": 27.483682,
        "lng": -99.551038,
        "location_source": "verificada",
        "housing_type": "Propia",
        "marital_status": "Casada",
        "occupation": "Docente",
        "employer_name": "Primaria Revolución",
        "net_monthly_salary": "22500",
        "references_text": "Casa azul frente a tienda de conveniencia",
        "id_checked": True,
        "credit_approved": True,
        "credit_limit": 48000,
    },
    {
        "name": "Héctor Manuel Quiroga",
        "phone": "8671234508",
        "email": "hector.quiroga@correo.mx",
        "address": "Calz. Revolución #1420",
        "neighborhood": "Buena Vista",
        "city": "Nuevo Laredo, Tamps.",
        "lat": 27.504633,
        "lng": -99.557860,
        "location_source": "verificada",
        "housing_type": "Propia",
        "marital_status": "Casado",
        "occupation": "Mecánico Diesel",
        "employer_name": "Taller Quiroga Hnos.",
        "net_monthly_salary": "26000",
        "references_text": "Barda de block gris con reja negra",
        "id_checked": True,
        "credit_approved": True,
        "credit_limit": 38000,
    },
]
