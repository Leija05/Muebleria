import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { FormField } from '@components/ui/FormField';
import { buildMeshTriangles } from '@components/three/zbuffer3DRenderer';
import { todayMatamorosIso } from '@lib/utils/format';
import { buildCreditApplicationPdfBytes } from '@lib/utils/creditApplicationPdf';
import { buildPurchaseOrderPdfBytes, buildQuotePdfBytes, buildSaleDocumentPdfBytes } from '@lib/utils/docPdf';
import { encodeQrMatrix } from '@lib/utils/qrMatrix';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { PublicCustomerPortalPage } from '@pages/public/PublicCustomerPortalPage';
import { buildSpreadsheetWorkbook } from '@lib/utils/spreadsheetExport';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { PrintPriceList, PrintPriceTags } from '@components/print/PrintPriceList';
import { BrandLogo } from '@components/ui/BrandLogo';
import { PrintDocs } from '@components/print/PrintDocs';
import { LicenseGate } from '@components/license/LicenseGate';
import { RenewalModal } from '@components/license/RenewalModal';
import { FurnitureComparator3D } from '@components/three/FurnitureComparator3D';
import { LiveDriversMap } from '@components/deliveries/LiveDriversMap';
import {
  classifyPriceCategory,
  formatPriceShort,
  groupProductsForPriceList,
} from '@lib/utils/priceList';
import { LICENSE_CONTACT, daysUntilLicense } from '@lib/licenses';
import type { ProductRecord, SaleDetail } from '@lib/types';

const product = (overrides: Partial<ProductRecord>): ProductRecord => ({
  id: 1,
  sku: 'TEST-1',
  name: 'Producto',
  price_cash: 1000,
  price_credit: 1000,
  min_stock: 0,
  stock: 0,
  reserved: 0,
  available: 0,
  active: true,
  ...overrides,
});

function mockQueryByKey(resolver: (key: readonly unknown[]) => unknown) {
  vi.mocked(useQuery).mockImplementation((options) => ({
    data: resolver(options.queryKey),
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
    status: 'success' as const,
    fetchStatus: 'idle' as const,
    isSuccess: true,
    isPending: false,
    isFetching: false,
    isRefetching: false,
    isStale: false,
    dataUpdatedAt: 0,
    errorUpdatedAt: 0,
    failureCount: 0,
    failureReason: null,
    isLoadingError: false,
    isRefetchError: false,
    isPlaceholderData: false,
    promise: Promise.resolve(undefined),
  }) as unknown as ReturnType<typeof useQuery>);
  vi.mocked(useMutation).mockReturnValue({
    mutateAsync: vi.fn(),
    mutate: vi.fn(),
    isPending: false,
    isIdle: true,
    isSuccess: false,
    isError: false,
    status: 'idle' as const,
    data: undefined,
    error: null,
    reset: vi.fn(),
    variables: undefined,
    failureCount: 0,
    failureReason: null,
    isPaused: false,
    context: undefined,
    submittedAt: 0,
  } as unknown as ReturnType<typeof useMutation>);
  vi.mocked(useQueryClient).mockReturnValue({
    invalidateQueries: vi.fn(),
    setQueriesData: vi.fn(),
    setQueryData: vi.fn(),
  } as unknown as ReturnType<typeof useQueryClient>);
}

describe('Lista de precios imprimible', () => {
  it('clasifica categorías y agrupa solo las que tienen productos', () => {
    const items: ProductRecord[] = [
      product({ id: 1, name: 'Colombia', category: 'recamara', price_cash: 27500 }),
      product({ id: 2, name: 'Nube', category: 'sala', price_cash: 20500 }),
      product({ id: 3, name: 'Madrid', category: 'comedor', shape_3d: 'silla-comedor', price_cash: 3100 }),
      product({ id: 4, name: 'Sofá Cama Dante', category: 'sala', shape_3d: 'sofa-cama', price_cash: 12900 }),
      product({ id: 5, name: 'Escritorio', category: 'oficina', price_cash: 6000 }),
    ];
    expect(classifyPriceCategory(items[2]!)).toBe('sillas-comedor');
    expect(classifyPriceCategory(items[3]!)).toBe('sofa-cama');
    const groups = groupProductsForPriceList(items);
    expect(groups.map((g) => g.key)).toEqual(['recamara', 'sala', 'sillas-comedor', 'sofa-cama', 'oficina']);
    expect(formatPriceShort(12900)).toBe('$12,900');
  });

  it('muestra logo, categorías, líneas punteadas y nunca el costo', () => {
    const items = [
      product({ id: 1, name: 'Dante', category: 'sofa-cama', price_cash: 12900 }),
      product({ id: 2, name: 'Colombia', category: 'recamara', price_cash: 27500 }),
    ];
    render(<PrintPriceList products={items} updatedAt="2026-12-30" />);
    expect(screen.getByRole('img', { name: 'Nova Furniture' })).toBeInTheDocument();
    expect(screen.getByText('Lista de precios')).toBeInTheDocument();
    expect(screen.getByText('Recámaras')).toBeInTheDocument();
    expect(screen.getByText('Sofá cama')).toBeInTheDocument();
    expect(screen.getByText('$12,900')).toBeInTheDocument();
    expect(screen.queryByText(/Costo/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Salas')).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Nova Furniture' })).toHaveClass('h-24');
  });

  it('muestra varias etiquetas de muebles en una sola hoja y usa logo SVG en la interfaz', () => {
    const items = [
      product({ id: 1, name: 'Sofá Cama Dante', price_cash: 12900 }),
      product({ id: 2, name: 'Colombia', price_cash: 27500 }),
      product({ id: 3, name: 'Madrid', price_cash: 3100 }),
    ];
    render(<PrintPriceTags products={items} />);
    expect(screen.getAllByRole('img', { name: 'Nova Furniture' })).toHaveLength(3);
    expect(screen.getByText('$12,900')).toBeInTheDocument();
    expect(screen.getByText('$27,500')).toBeInTheDocument();
    expect(screen.getByText('$3,100')).toBeInTheDocument();

    render(<BrandLogo size="lg" />);
    const brandSvg = screen.getAllByRole('img', { name: 'Nova Furniture' }).find((el) => el.tagName.toLowerCase() === 'svg');
    expect(brandSvg).toBeDefined();
    expect(brandSvg?.querySelector('rect[fill="#FFFFFF"]')).toBeNull();
  });
});

describe('Recibo de pago con saldo histórico', () => {
  beforeEach(() => mockQueryByKey(() => undefined));

  it('usa saldo anterior y nuevo saldo del momento del pago, no el saldo de hoy', () => {
    const sale: SaleDetail = {
      id: 589,
      customer_id: 1,
      customer: 'Cliente',
      seller_id: 1,
      seller: 'Vendedor',
      type: 'credito',
      status: 'liquidada',
      subtotal: 18000,
      discount: 0,
      total: 18000,
      down_payment: 0,
      paid: 18000,
      balance: 0,
      overdue: 0,
      items: [{ id: 1, product_id: 1, sku: 'SOF-1', name: 'Sofá', qty: 1, unit_price: 18000, delivered_qty: 1 }],
      installments: [],
      day: '2026-12-01',
      created_at: '2026-12-01T12:00:00Z',
      deliveries: [],
      customerData: { id: 1, name: 'Cliente', phone: '8670000000', address: 'Av. Niños Héroes #2021', id_checked: true, credit_approved: true, credit_limit: 0 },
      payments: [
        {
          id: 99,
          sale_id: 589,
          amount: 2000,
          method: 'efectivo',
          concept: 'abono',
          user_id: 1,
          user_name: 'Cajero',
          voided: false,
          day: '2026-12-05',
          created_at: '2026-12-05T12:00:00Z',
          balance_before: 12000,
          balance_after: 10000,
        },
      ],
    };
    render(<PrintDocs sale={sale} doc="recibo-99" />);
    expect(screen.getByRole('img', { name: 'Nova Furniture' })).toBeInTheDocument();
    expect(screen.getByText('Recibo de Pago #99')).toBeInTheDocument();
    expect(screen.getByText('Saldo anterior')).toBeInTheDocument();
    expect(screen.getByText('Nuevo saldo')).toBeInTheDocument();
    expect(screen.getAllByText('$12,000.00').length).toBeGreaterThan(0);
    expect(screen.getAllByText('$10,000.00').length).toBeGreaterThan(0);
  });
});

describe('Puerta de licencias', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('muestra código único de computadora, campo de token y contacto del desarrollador', async () => {
    mockQueryByKey(() => ({
      activated: false,
      expired: false,
      warning: false,
      warning_message: 'Activa tu licencia para usar el sistema.',
      expires_at: null,
      contact: LICENSE_CONTACT,
      device_code: 'NF-1111-2222-3333-4444',
      slot: 'web',
    }));
    render(
      <LicenseGate>
        <div>APP PROTEGIDA</div>
      </LicenseGate>
    );
    expect(await screen.findByTestId('device-code')).toHaveTextContent('NF-1111-2222-3333-4444');
    expect(screen.getByLabelText(/Token del desarrollador/i)).toBeInTheDocument();
    expect(screen.getByText(LICENSE_CONTACT.email)).toBeInTheDocument();
    expect(screen.queryByText('APP PROTEGIDA')).not.toBeInTheDocument();
  });

  it('permite el acceso y avisa cuando faltan menos de 7 días para vencer', async () => {
    const exp = new Date();
    exp.setDate(exp.getDate() + 5);
    const expires = `${exp.getFullYear()}-${String(exp.getMonth() + 1).padStart(2, '0')}-${String(exp.getDate()).padStart(2, '0')}`;
    mockQueryByKey(() => ({
      activated: true,
      expired: false,
      warning: true,
      warning_message: 'Tu licencia vence en 5 día(s).',
      expires_at: expires,
      days_remaining: 5,
      contact: LICENSE_CONTACT,
      device_code: 'NF-1111-2222-3333-4444',
      slot: 'web',
    }));
    render(
      <LicenseGate>
        <div>APP PROTEGIDA</div>
      </LicenseGate>
    );
    expect(screen.getByText('APP PROTEGIDA')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Tu licencia vence en 5 día(s).'));
    expect(daysUntilLicense(expires)).toBe(5);
  });

  it('no entra en bucle infinito cuando useMutation devuelve una nueva referencia en cada render', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mockQueryByKey(() => ({
      activated: true,
      expired: false,
      warning: false,
      warning_message: null,
      expires_at: '2027-12-31',
      contact: LICENSE_CONTACT,
      device_code: 'NF-1111-2222-3333-4444',
      slot: 'web',
    }));
    vi.mocked(useMutation).mockImplementation(
      () =>
        ({
          mutateAsync: vi.fn(),
          isPending: false,
          isError: false,
          error: null,
          reset: vi.fn(),
        }) as unknown as ReturnType<typeof useMutation>
    );
    render(
      <LicenseGate>
        <div>SIN BUCLE</div>
      </LicenseGate>
    );
    expect(await screen.findByText('SIN BUCLE')).toBeInTheDocument();
    expect(errorSpy).not.toHaveBeenCalledWith(expect.stringContaining('Maximum update depth exceeded'), expect.anything());
  });

  it('muestra precios de renovación sin implementación en el modal de renovar', () => {
    render(
      <RenewalModal
        open
        onClose={vi.fn()}
        status={{
          activated: true,
          expired: false,
          warning: true,
          warning_message: 'Vence pronto',
          days_remaining: 4,
          expires_at: '2027-01-10',
          device_code: 'NF-1111-2222-3333-4444',
          slot: 'web',
          contact: LICENSE_CONTACT,
        }}
      />
    );
    expect(screen.getByText('Renovación mensual')).toBeInTheDocument();
    expect(screen.getByText('$4,597')).toBeInTheDocument();
    expect(screen.queryByText('$12,097')).not.toBeInTheDocument();
  });
});

describe('Comparador 3D de muebles', () => {
  it('compara medidas reales, contado y abono quincenal de dos muebles', () => {
    const p1 = product({
      id: 1,
      sku: 'SOFA-A',
      name: 'Sofá Aurora 3P',
      category: 'sala',
      price_cash: 10000,
      price_credit: 12000,
      max_cash_discount_pct: 20,
      width_cm: 220,
      height_cm: 85,
      depth_cm: 95,
      available: 4,
    });
    const p2 = product({
      id: 2,
      sku: 'SOFA-B',
      name: 'Sofá Milán 2P',
      category: 'sala',
      price_cash: 8000,
      price_credit: 9600,
      width_cm: 180,
      height_cm: 82,
      depth_cm: 90,
      available: 2,
    });
    render(
      <FurnitureComparator3D
        products={[p1, p2]}
        onInspectProduct={vi.fn()}
        onAddToRoom={vi.fn()}
        onSellProduct={vi.fn()}
      />
    );
    expect(screen.getByText('Comparador & Personalizador 3D en piso')).toBeInTheDocument();
    expect(screen.getByText(/Sofá Aurora 3P es 40 cm más ancho/i)).toBeInTheDocument();
    expect(screen.getByText(/Con -20%: \$8,000\.00/i)).toBeInTheDocument();
  });
});

describe('Mapa de rastreo en vivo', () => {
  it('muestra sucursal, repartidores con GPS en vivo y distancia', () => {
    render(
      <LiveDriversMap
        branch={{ lat: 27.4858, lng: -99.5075, address: 'Av. Niños Héroes #2021' }}
        drivers={[
          {
            user_id: 7,
            user_name: 'Pedro Reparto',
            role: 'repartidor',
            lat: 27.5007,
            lng: -99.5472,
            delivery_id: 10,
            delivery_customer: 'Ana López Pérez',
            returning_to_branch: false,
            distance_to_branch_m: 1450,
            tracking: true,
          },
        ]}
        selectedDriverId={7}
        onSelectDriver={vi.fn()}
      />
    );
    expect(screen.getByText(/1 en vivo · 1 con GPS/i)).toBeInTheDocument();
    expect(screen.getByText('Sucursal')).toBeInTheDocument();
    expect(screen.getAllByText(/Pedro Reparto/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Entrega #10 · Ana López Pérez/i)).toBeInTheDocument();
    expect(screen.getByText(/Sucursal: 1\.45 km/i)).toBeInTheDocument();
  });
});

describe('Fase 1 Crítico · FormField y Cilindros 3D', () => {
  it('FormField type=number acepta cantidades negativas (ajustes de stock)', async () => {
    const onSubmit = vi.fn();
    function TestNegativeForm() {
      const { control, handleSubmit } = useForm<{ qty: string }>({ defaultValues: { qty: '-3' } });
      return (
        <form onSubmit={(e) => { void handleSubmit(onSubmit)(e); }}>
          <FormField control={control} name="qty" label="Cantidad" type="number" required />
          <button type="submit">Aplicar</button>
        </form>
      );
    }
    render(<TestNegativeForm />);
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0]?.[0]).toEqual({ qty: '-3' });
  });

  it('zbuffer3DRenderer mantiene visibles las caras frontales de cilindros', () => {
    const tris = buildMeshTriangles(
      {
        kind: 'cylinder',
        x: 0,
        y: 0,
        z: 0,
        w: 0.4,
        h: 1.0,
        d: 0.4,
        color: '#8b5e3c',
        segments: 12,
      },
      0,
      0.2,
      200,
      200,
      200
    );
    // Debe haber triángulos laterales frontales con normal apuntando hacia +z (normal.z > 0.2)
    const frontSideTris = tris.filter((t) => t.normal.z > 0.2 && Math.abs(t.normal.y) < 0.5);
    expect(frontSideTris.length).toBeGreaterThanOrEqual(4);
  });

  it('todayMatamorosIso mantiene el día local de Nuevo Laredo por la noche cuando UTC ya cambió de día', () => {
    // 2027-01-02T03:30:00Z = 2027-01-01 21:30 CST en America/Matamoros
    const nightUtc = new Date('2027-01-02T03:30:00.000Z');
    expect(todayMatamorosIso(nightUtc)).toBe('2027-01-01');
  });
});

describe('Exportación Excel (.xlsx) con logo e identidad', () => {
  it('genera libro OOXML válido con logotipo PNG incrustado, teléfonos como texto y sin arte ASCII', () => {
    const fakePng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);
    const xlsx = buildSpreadsheetWorkbook(
      'ventas-2027-01-01.csv',
      ['Folio', 'Fecha', 'Cliente', 'Teléfono', 'Tipo', 'Estado', 'Total', 'Pagado', 'Saldo', 'Atraso'],
      [['0010', '01/01/2027', 'Ana López', '8671048142', 'contado', 'liquidada', 32300, 32300, 0, 0]],
      {
        title: 'Catálogo de ventas',
        subtitle: 'Estado: todos · Tipo: todos',
        summary: ['TOTAL VENDIDO: $32,300.00', 'SALDO POR COBRAR: $0.00'],
        logoBytes: fakePng,
      },
    );

    // Firma ZIP PK\x03\x04
    expect(xlsx[0]).toBe(0x50);
    expect(xlsx[1]).toBe(0x4b);
    expect(xlsx[2]).toBe(0x03);
    expect(xlsx[3]).toBe(0x04);

    const text = new TextDecoder().decode(xlsx);
    expect(text).toContain('xl/workbook.xml');
    expect(text).toContain('xl/styles.xml');
    expect(text).toContain('xl/worksheets/sheet1.xml');
    expect(text).toContain('xl/drawings/drawing1.xml');
    expect(text).toContain('xl/media/logo.png');
    expect(text).toContain('8671048142');
    expect(text).toContain('inlineStr');
    expect(text).toContain('#,##0.00');
    expect(text).not.toContain('██');
  });
});

describe('Solicitud de Crédito PDF 100% vectorial (1 página Carta)', () => {
  it('genera PDF 1.4 válido de exactamente 1 página con fuentes Type1 sin imágenes rasterizadas', () => {
    const pdfBytes = buildCreditApplicationPdfBytes(
      {
        id: 7,
        name: 'Diana Elizabeth Morales',
        phone: '8671234507',
        address: 'Av. Luis Donaldo Colosio #215',
        neighborhood: 'Luis Donaldo Colosio',
        city: 'Nuevo Laredo, Tamps.',
        housing_type: 'Propia',
        marital_status: 'Casada',
        occupation: 'Docente',
        id_checked: true,
        credit_approved: true,
        credit_limit: 48000,
      },
      { name: 'Nova Furniture' },
      false
    );

    const text = new TextDecoder('latin1').decode(pdfBytes);
    expect(text.startsWith('%PDF-1.4\n')).toBe(true);
    expect(text).toContain('/Type /Pages /Kids [3 0 R] /Count 1');
    expect(text).toContain('/MediaBox [0 0 612 792]');
    expect(text).toContain('/BaseFont /Helvetica');
    expect(text).toContain('/Encoding /WinAnsiEncoding');
    expect(text).not.toContain('/Subtype /Image');
    expect(text).toContain('%%EOF');
  });
});

describe('Ola 2B · QR real y PDFs vectoriales de venta y cotización', () => {
  it('genera matriz QR ISO válida con patrones buscadores en las 3 esquinas', () => {
    const matrix = encodeQrMatrix('https://novafurniture.app/catalogo/15');
    const n = matrix.length;
    expect(n).toBeGreaterThanOrEqual(21);
    expect(n).toBe((matrix[0] ?? []).length);
    // Centro de los 3 finder patterns (arriba-izq, arriba-der, abajo-izq)
    expect(matrix[3]?.[3]).toBe(true);
    expect(matrix[3]?.[n - 4]).toBe(true);
    expect(matrix[n - 4]?.[3]).toBe(true);
    // Borde blanco del finder pattern arriba-izq en (7,7)
    expect(matrix[7]?.[7]).toBe(false);
  });

  it('genera PDF vectorial válido para Nota de Venta y Cotización', () => {
    const salePdf = buildSaleDocumentPdfBytes(
      {
        id: 42,
        customer_id: 1,
        customer: 'Laura Garza',
        phone: '8670001122',
        seller_id: 1,
        seller: 'Vendedor',
        type: 'credito',
        status: 'activa',
        subtotal: 12000,
        discount: 0,
        total: 12000,
        down_payment: 2000,
        paid: 2000,
        balance: 10000,
        overdue: 0,
        frequency: 'quincenal',
        num_payments: 4,
        items: [{ id: 1, product_id: 1, sku: 'SALA-1', name: 'Sala Verona', qty: 1, unit_price: 12000, delivered_qty: 0 }],
        installments: [{ number: 1, due_date: '2027-02-01', amount: 2500 }],
        day: '2027-01-02',
        created_at: '2027-01-02T12:00:00Z',
        deliveries: [],
        payments: [],
      },
      'pagare',
      { name: 'Nova Furniture' }
    );
    const saleText = new TextDecoder('latin1').decode(salePdf);
    expect(saleText.startsWith('%PDF-1.4\n')).toBe(true);
    expect(saleText).toContain('/BaseFont /Helvetica');
    expect(saleText).toContain('%%EOF');

    const quotePdf = buildQuotePdfBytes(
      {
        id: 9,
        customer_id: 1,
        customer: 'Carlos Ruiz',
        seller_id: 1,
        seller: 'Vendedor',
        items: [{ product_id: 1, sku: 'SOF-9', name: 'Sofá Milán', qty: 1, price_cash: 8500, price_credit: 9900 }],
        total_cash: 8500,
        total_credit: 9900,
        valid_until: '2027-01-20',
        created_at: '2027-01-02T12:00:00Z',
      },
      { name: 'Nova Furniture' }
    );
    const quoteText = new TextDecoder('latin1').decode(quotePdf);
    expect(quoteText.startsWith('%PDF-1.4\n')).toBe(true);
    expect(quoteText).toContain('%%EOF');
  });
});

describe('Olas 2A y 3A · QR multi-versión (V7+), Orden de compra PDF y Portal Cliente', () => {
  it('codifica URLs largas (>120 bytes) en versiones QR V7–V10 sin truncation ni fallos', () => {
    const longUrl = 'https://novafurniture-store.com/catalogo/producto-edicion-especial-roble-europeo-kingsize-2027-nuevo-laredo-tamaulipas?ref=whatsapp_qr_v10';
    expect(longUrl.length).toBeGreaterThan(120);
    const matrix = encodeQrMatrix(longUrl);
    const n = matrix.length;
    expect(n).toBeGreaterThanOrEqual(45);
    expect(matrix[3]?.[3]).toBe(true);
    expect(matrix[3]?.[n - 4]).toBe(true);
    expect(matrix[n - 4]?.[3]).toBe(true);
  });

  it('genera PDF vectorial válido para Orden de Compra a Proveedor CPP', () => {
    const poPdf = buildPurchaseOrderPdfBytes(
      {
        id: 14,
        supplier_id: 3,
        supplier: 'Maderas del Norte',
        detail: '2x Comedor Roble',
        status: 'parcial',
        total: 18500,
        paid: 5000,
        notes: 'Entregar en puerta trasera',
        items: [{ product_id: 1, name: 'Comedor Roble', qty: 2, received_qty: 1, cost: 9250 }],
        created_at: '2027-01-02T12:00:00Z',
      },
      { id: 3, name: 'Maderas del Norte' },
      { name: 'Nova Furniture' }
    );
    const text = new TextDecoder('latin1').decode(poPdf);
    expect(text.startsWith('%PDF-1.4\n')).toBe(true);
    expect(text).toContain('/BaseFont /Helvetica');
    // WinAnsi hex de "ORDEN DE COMPRA"
    expect(text).toContain('4f5244454e20444520434f4d505241');
    expect(text).toContain('%%EOF');
  });

  it('renderiza PublicCustomerPortalPage con estado de cuenta público seguro', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
        business: {
          name: 'Nova Furniture',
          address: 'Av. Niños Héroes #2021',
          city: 'Nuevo Laredo, Tamps.',
          phone: '8671048142',
          whatsapp_prefix: '52',
        },
        account: {
          sale_id: 55,
          day: '2027-01-02',
          type: 'credito',
          status: 'activa',
          customer_name: 'Diana Morales',
          total: 12000,
          discount: 0,
          down_payment: 2000,
          paid: 4000,
          refunded: 0,
          balance: 8000,
          overdue: 0,
          days_overdue: 0,
          late_fee: 0,
          late_fee_condoned: false,
          frequency: 'quincenal',
          num_payments: 4,
          items: [{ name: 'Sala Toscana', sku: 'SAL-1', qty: 1, unit_price: 12000 }],
          payments: [{ id: 8, day: '2027-01-02', amount: 2000, method: 'efectivo', concept: 'enganche' }],
          installments: [{ number: 1, due_date: '2027-01-17', amount: 2500, paid: 2000 }],
          deliveries: [],
        },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);
    try {
      render(
        <MemoryRouter initialEntries={['/mi-cuenta/55.1.abcdef0123456789abcd']}>
          <Routes>
            <Route path="/mi-cuenta/:token" element={<PublicCustomerPortalPage />} />
          </Routes>
        </MemoryRouter>
      );
      await waitFor(() => expect(screen.getByText('Diana Morales')).toBeInTheDocument());
      expect(screen.getByText(/Sala Toscana/)).toBeInTheDocument();
      expect(screen.getByText('Pago #1')).toBeInTheDocument();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
