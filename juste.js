// ═══════════════════════════════════════════════════
// ESTADO GLOBAL Y CONFIGURACIÓN
// ═══════════════════════════════════════════════════
const STORAGE_KEY = 'kardex_v2';

let APP = {
    sedes: ["Centro","Expres","Guardia Civil","Bustamante","Paseo Central","Sachaca","Cerro Colorado"],
    productos: [
        { sku: "BELLATIN-01", nombre: "Barras",      unidad: "Unidades" },
        { sku: "BELLATIN-02", nombre: "Brownies",    unidad: "Unidades" },
        { sku: "BELLATIN-03", nombre: "Galleats",    unidad: "Unidades" },
        { sku: "BELLATIN-04", nombre: "Sandwiches",  unidad: "Unidades" },
        { sku: "BELLATIN-05", nombre: "Muffins",     unidad: "Unidades" },
        { sku: "BELLATIN-06", nombre: "Paneton",     unidad: "Unidades" }
    ],
    historial: []
};

let stockCache = {};
let sortDir = { campo: 'fecha', asc: false };

// 📦 A. MÓDULO DE PERSISTENCIA (STORAGE)
const StorageModule = {
    guardar: function() {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(APP));
        InventoryModule.invalidarCache();
    },
    cargar: function() {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
            try {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) {
                    APP.historial = parsed;
                } else {
                    Object.assign(APP, parsed);
                }
            } catch(e) {
                console.error("Error al leer base de datos local.");
            }
        }
        InventoryModule.invalidarCache();
    }
};

// ⚙️ B. MÓDULO DE LOGÍSTICA DE INVENTARIOS (INVENTORY)
const InventoryModule = {
    invalidarCache: function() {
        stockCache = {};
        APP.historial.forEach(mov => {
            const key = `${mov.sede}::${mov.sku}`;
            if (stockCache[key] === undefined) stockCache[key] = 0;
            stockCache[key] += mov.esEntrada ? mov.cantidad : -mov.cantidad;
        });
    },
    getStock: function(sede, sku) {
        return stockCache[`${sede}::${sku}`] ?? 0;
    },
    getStockGlobal: function(sku) {
        return APP.sedes.reduce((sum, s) => sum + this.getStock(s, sku), 0);
    }
};

// 📋 C. MÓDULO DE HISTORIAL Y MOTOR DE PAGINACIÓN (HISTORIAL)
const HistorialModule = {
    paginaActual: 1,
    registrosPorPagina: 20, // Cantidad controlada de elementos por página

    cambiarPagina: function(direccion) {
        this.paginaActual += direccion;
        this.renderizar();
    },
    filtrar: function() {
        this.paginaActual = 1; // Devuelve al inicio al buscar
        this.renderizar();
    },
    limpiarFiltros: function() {
        ['filtroSede','filtroSku','filtroTipo','filtroBusqueda'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.value = '';
        });
        this.filtrar();
    },
    renderizar: function() {
        const tbody = document.getElementById('tablaHistorial');
        if (!tbody) return;

        const fSede  = document.getElementById('filtroSede')?.value || '';
        const fSku   = document.getElementById('filtroSku')?.value || '';
        const fTipo  = document.getElementById('filtroTipo')?.value || '';
        const fBusc  = (document.getElementById('filtroBusqueda')?.value || '').toLowerCase().trim();

        // 1. Algoritmo de filtrado rápido
        let datos = APP.historial.filter(mov => {
            return  (!fSede || mov.sede === fSede) &&
                    (!fSku  || mov.sku  === fSku)  &&
                    (!fTipo || mov.tipo === fTipo)  &&
                    (!fBusc || mov.documento.toLowerCase().includes(fBusc) || (mov.obs||'').toLowerCase().includes(fBusc));
        });

        // 2. Criterio de ordenación nativa
        datos.sort((a, b) => {
            let va = a[sortDir.campo] || '', vb = b[sortDir.campo] || '';
            return sortDir.asc ? (va > vb ? 1 : -1) : (va < vb ? 1 : -1);
        });

        const totalRegistros = datos.length;
        document.getElementById('contadorMovimientos').textContent = `${totalRegistros} registro${totalRegistros !== 1 ? 's' : ''}`;

        if (totalRegistros === 0) {
            tbody.innerHTML = `<tr><td colspan="10"><div class="empty-state"><div class="icon">📭</div><p>No hay movimientos con los filtros aplicados.</p></div></td></tr>`;
            document.getElementById('paginacionInfo').textContent = "Mostrando 0 de 0 registros";
            document.getElementById('btnPrevPage').disabled = true;
            document.getElementById('btnNextPage').disabled = true;
            return;
        }

        // 3. Segmentación por páginas (Paginador)
        const totalPaginas = Math.ceil(totalRegistros / this.registrosPorPagina) || 1;
        if (this.paginaActual > totalPaginas) this.paginaActual = totalPaginas;
        if (this.paginaActual < 1) this.paginaActual = 1;

        const inicio = (this.paginaActual - 1) * this.registrosPorPagina;
        const fin = inicio + this.registrosPorPagina;
        const registrosPagina = datos.slice(inicio, fin);

        // 4. Inyección en DOM controlada
        const fragment = document.createDocumentFragment();
        registrosPagina.forEach((mov) => {
            const prod = APP.productos.find(p => p.sku === mov.sku);
            const nombre = prod ? prod.nombre : mov.sku;
            const tipoClass = mov.esEntrada ? 'badge-green' : (mov.tipo.includes('Merma') || mov.tipo.includes('Ajuste Negativo') ? 'badge-red' : 'badge-amber');
            const realIdx = APP.historial.indexOf(mov);

            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td class="mono">${formatearFecha(mov.fecha)}</td>
                <td style="font-weight:600">${mov.sede}</td>
                <td class="mono" style="color:var(--muted)">${mov.sku}</td>
                <td>${nombre}</td>
                <td><span class="badge ${tipoClass}">${mov.tipo}</span></td>
                <td class="text-right" style="color:#34d399; font-weight:700">${mov.esEntrada ? mov.cantidad : '—'}</td>
                <td class="text-right" style="color:#f87171; font-weight:700">${!mov.esEntrada ? mov.cantidad : '—'}</td>
                <td class="mono">${mov.documento}</td>
                <td style="color:var(--muted); font-size:11px; max-width:120px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${mov.obs||''}">${mov.obs||'—'}</td>
                <td><button class="delete-btn" onclick="AppCore.eliminarMovimiento(${realIdx})" title="Eliminar">×</button></td>`;
            fragment.appendChild(tr);
        });
        tbody.innerHTML = '';
        tbody.appendChild(fragment);

        // 5. Configurar estados de la barra de control inferior
        document.getElementById('paginacionInfo').textContent = `Mostrando ${inicio + 1}-${Math.min(fin, totalRegistros)} de ${totalRegistros} (Pág. ${this.paginaActual}/${totalPaginas})`;
        document.getElementById('btnPrevPage').disabled = (this.paginaActual === 1);
        document.getElementById('btnNextPage').disabled = (this.paginaActual === totalPaginas);
    }
};

// 🎮 D. MÓDULO CONTROLADOR PRINCIPAL (APPCORE)
const AppCore = {
    inicializarSelectores: function() {
        poblarSelect('sede', APP.sedes, s => s, s => s);
        poblarSelect('sedeDestino', APP.sedes, s => s, s => s);
        poblarSelect('filtroSede', APP.sedes, s => `Sede: ${s}`, s => s, 'Todas las Sedes');
        poblarSelect('filtroSku', APP.productos, p => p.sku, p => p.sku, 'Todos los Productos');

        // IMPLEMENTACIÓN: Motor de Autocompletado (Datalist)
        const dl = document.getElementById('listaProductosDatalist');
        if(dl) {
            dl.innerHTML = APP.productos.map(p => `<option value="${p.sku}">${p.nombre}</option>`).join('');
        }
    },
    evaluarCamposTraslado: function() {
        const tipo = document.getElementById('tipoOperacion').value;
        const wrapper = document.getElementById('wrapperSedeDestino');
        const sedeDestino = document.getElementById('sedeDestino');
        if (tipo === "Salida por Traslado") {
            wrapper.classList.remove('hidden');
            sedeDestino.setAttribute('required', 'required');
        } else {
            wrapper.classList.add('hidden');
            sedeDestino.removeAttribute('required');
        }
    },
    procesarFormulario: function(e) {
        e.preventDefault();
        hideFormAlert();

        const fechaActual = new Date().toISOString(); // IMPLEMENTACIÓN: Cambio a Fechas Estándar ISO
        const sedeOrigen  = document.getElementById('sede').value;
        const skuIngresado = document.getElementById('sku').value.trim().toUpperCase();
        const tipo        = document.getElementById('tipoOperacion').value;
        const cantidad    = parseFloat(document.getElementById('cantidad').value);
        const doc         = document.getElementById('documento').value.trim();
        const obs         = document.getElementById('observacion').value.trim();

        // Candado A: Validar catálogo general
        const prodValido = APP.productos.find(p => p.sku === skuIngresado);
        if(!prodValido) {
            showFormAlert(`El código de producto (SKU) "${skuIngresado}" no existe en el catálogo principal.`);
            return;
        }

        if (!sedeOrigen || !skuIngresado || !tipo || !cantidad || !doc) {
            showFormAlert("Completa todos los campos requeridos.");
            return;
        }

        const esEntrada = tipo === "Ingreso" || tipo === "Entrada por Traslado" || tipo === "Ajuste Positivo";

        // IMPLEMENTACIÓN: Candado restrictivo ante Stocks Negativos
        if (!esEntrada) {
            const stockDisponible = InventoryModule.getStock(sedeOrigen, skuIngresado);
            if (cantidad > stockDisponible) {
                showFormAlert(`Operación rechazada por inventario insuficiente: La sede "${sedeOrigen}" cuenta con ${stockDisponible} unidades disponibles de [${skuIngresado}] ${prodValido.nombre}. Intentas retirar: ${cantidad}.`);
                toast('Error: Stock insuficiente', 'error');
                return;
            }
        }

        if (tipo === "Salida por Traslado") {
            const destino = document.getElementById('sedeDestino').value;
            if (sedeOrigen === destino) {
                showFormAlert("La sede origen y destino no pueden ser iguales.");
                return;
            }
            APP.historial.push({ fecha: fechaActual, sede: sedeOrigen, sku: skuIngresado, tipo: "Salida por Traslado",   cantidad, esEntrada: false, documento: doc, obs });
            APP.historial.push({ fecha: fechaActual, sede: destino,    sku: skuIngresado, tipo: "Entrada por Traslado",  cantidad, esEntrada: true,  documento: `TR-Recibido (${doc})`, obs });
        } else {
            APP.historial.push({ fecha: fechaActual, sede: sedeOrigen, sku: skuIngresado, tipo, cantidad, esEntrada, documento: doc, obs });
        }

        StorageModule.guardar();
        document.getElementById('kardexForm').reset();
        this.evaluarCamposTraslado();
        toast(`Movimiento registrado con éxito`, 'success');
        switchTab('stock');
    },
    eliminarMovimiento: function(idx) {
        abrirModal('Eliminar movimiento', '¿Estás seguro de eliminar este movimiento del historial? Esta acción recalculará los almacenes.', () => {
            APP.historial.splice(idx, 1);
            StorageModule.guardar();
            HistorialModule.renderizar();
            renderizarStock();
            toast('Movimiento eliminado', 'warning');
        });
    }
};

// 📅 UTILERÍA: FORMATEADOR DE FECHAS ISO
function formatearFecha(fechaISO) {
    if (!fechaISO) return '-';
    if (!fechaISO.includes('T')) return fechaISO; // Compatibilidad con strings antiguos
    const d = new Date(fechaISO);
    if (isNaN(d.getTime())) return fechaISO;

    const dia = String(d.getDate()).padStart(2, '0');
    const mes = String(d.getMonth() + 1).padStart(2, '0');
    const anio = d.getFullYear();
    const hora = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${dia}/${mes}/${anio} ${hora}:${min}`;
}

// ═══════════════════════════════════════════════════
// INICIALIZADORES SCRIPT INLINE DE CARGA
// ═══════════════════════════════════════════════════
window.onload = function() {
    StorageModule.cargar();
    AppCore.inicializarSelectores();
    HistorialModule.renderizar();
    renderizarStock();
    renderizarDashboard();
    renderizarAdmin();
    
    document.getElementById('kardexForm').addEventListener('submit', function(e){ AppCore.procesarFormulario(e); });
    document.getElementById('tipoOperacion').addEventListener('change', function(){ AppCore.evaluarCamposTraslado(); });
    document.getElementById('sede').addEventListener('change', function(){ AppCore.evaluarCamposTraslado(); });
};

function poblarSelect(id, arr, labelFn, valFn, placeholder) {
    const el = document.getElementById(id);
    if (!el) return;
    const prev = el.value;
    el.innerHTML = placeholder ? `<option value="">${placeholder}</option>` : '';
    arr.forEach(item => {
        const opt = document.createElement('option');
        opt.value = valFn(item);
        opt.textContent = labelFn(item);
        el.appendChild(opt);
    });
    if (prev) el.value = prev;
}

function switchTab(tabId) {
    document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('block'));
    document.querySelectorAll('.tab-btn').forEach(el => el.classList.remove('tab-active'));
    document.getElementById(`content-${tabId}`).classList.add('block');
    document.getElementById(`tab-${tabId}`).classList.add('tab-active');
    if (tabId === 'historial') HistorialModule.renderizar();
    if (tabId === 'stock') renderizarStock();
    if (tabId === 'dashboard') renderizarDashboard();
    if (tabId === 'admin') renderizarAdmin();
}

function showFormAlert(msg) {
    const el = document.getElementById('formAlert');
    el.textContent = '⚠️ ' + msg;
    el.classList.remove('hidden');
}
function hideFormAlert() {
    document.getElementById('formAlert').classList.add('hidden');
}

function ordenarHistorial(campo) {
    if (sortDir.campo === campo) sortDir.asc = !sortDir.asc;
    else { sortDir.campo = campo; sortDir.asc = true; }
    HistorialModule.renderizar();
}

// ═══════════════════════════════════════════════════
// STOCK (Caché O(1))
// ═══════════════════════════════════════════════════
function renderizarStock() {
    const cabecera = document.getElementById('cabeceraStock');
    const tbody = document.getElementById('tablaStock');
    const filtro = (document.getElementById('filtroStockProducto')?.value || '').toLowerCase();
    const ocultarCeros = document.getElementById('ocultarCeros')?.checked;

    let hHtml = `<th>Código</th><th>Descripción</th>`;
    APP.sedes.forEach(s => hHtml += `<th class="text-center" style="white-space:nowrap">${s}</th>`);
    hHtml += `<th class="text-center" style="background:rgba(16,185,129,0.15); color:#34d399;">Global</th>`;
    cabecera.innerHTML = hHtml;

    const fragment = document.createDocumentFragment();
    let visible = 0;

    APP.productos.forEach(prod => {
        if (filtro && !prod.nombre.toLowerCase().includes(filtro) && !prod.sku.toLowerCase().includes(filtro)) return;

        let totalGlobal = 0;
        let colsHtml = '';

        APP.sedes.forEach(sede => {
            const s = InventoryModule.getStock(sede, prod.sku);
            totalGlobal += s;
            const cls = s < 0 ? 'stock-neg' : (s === 0 ? 'stock-zero' : 'stock-pos');
            colsHtml += `<td class="text-center ${cls}">${s}</td>`;
        });

        if (ocultarCeros && totalGlobal === 0) return;
        visible++;

        const gCls = totalGlobal < 0 ? 'stock-global-neg' : (totalGlobal === 0 ? 'stock-global-zero' : 'stock-global-pos');
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td class="mono">${prod.sku}</td>
            <td>${prod.nombre}</td>
            ${colsHtml}
            <td class="text-center ${gCls}">${totalGlobal}</td>`;
        fragment.appendChild(tr);
    });

    tbody.innerHTML = '';
    if (visible === 0) {
        tbody.innerHTML = `<tr><td colspan="${APP.sedes.length + 3}"><div class="empty-state"><div class="icon">📦</div><p>Sin productos para mostrar.</p></div></td></tr>`;
    } else {
        tbody.appendChild(fragment);
    }
}

// ═══════════════════════════════════════════════════
// DASHBOARD (Métricas y Gráficos CSS)
// ═══════════════════════════════════════════════════
function renderizarDashboard() {
    const total = APP.historial.length;
    const ingresos = APP.historial.filter(m => m.esEntrada).length;
    const salidas = total - ingresos;

    // IMPLEMENTACIÓN: Conteo de "Hoy" robusto usando cadenas ISO y regionales legadas
    const hoy = new Date();
    const yyyy = hoy.getFullYear();
    const mm = String(hoy.getMonth() + 1).padStart(2, '0');
    const dd = String(hoy.getDate()).padStart(2, '0');
    const isoHoy = `${yyyy}-${mm}-${dd}`;
    const regionalHoy = hoy.toLocaleDateString('es-PE');

    const hoyCount = APP.historial.filter(m => {
        if(!m.fecha) return false;
        return m.fecha.includes('T') ? m.fecha.startsWith(isoHoy) : m.fecha.startsWith(regionalHoy);
    }).length;

    document.getElementById('statsGrid').innerHTML = `
        <div class="stat-card"><div class="label">Movimientos Hoy</div><div class="value val-amber">${hoyCount}</div><div class="sub">operaciones realizadas</div></div>
        <div class="stat-card"><div class="label">Ingresos Totales</div><div class="value val-green">${ingresos}</div><div class="sub">entradas registradas</div></div>
        <div class="stat-card"><div class="label">Salidas Totales</div><div class="value val-red">${salidas}</div><div class="sub">egresos registrados</div></div>
        <div class="stat-card"><div class="label">Productos Catálogo</div><div class="value val-blue">${APP.productos.length}</div><div class="sub">en maestro de ítems</div></div>
    `;

    const conteoSedes = {};
    APP.sedes.forEach(s => conteoSedes[s] = 0);
    APP.historial.forEach(m => { if(conteoSedes[m.sede] !== undefined) conteoSedes[m.sede]++; });
    const maxMov = Math.max(...Object.values(conteoSedes), 1);
    const chartHtml = APP.sedes.map(s => {
        const pct = Math.round((conteoSedes[s]/maxMov)*100);
        return `<div style="margin-bottom:10px;">
            <div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:4px;">
                <span>${s}</span><span class="mono" style="color:var(--accent)">${conteoSedes[s]}</span>
            </div>
            <div style="height:6px; background:var(--surface2); border-radius:3px; overflow:hidden;">
                <div style="width:${pct}%; height:100%; background:var(--accent); border-radius:3px; transition:width 0.5s;"></div>
            </div>
        </div>`;
    }).join('');
    document.getElementById('chartSedes').innerHTML = chartHtml || '<p style="color:var(--muted); font-size:13px;">Sin datos aún.</p>';

    const ultimos = [...APP.historial].slice(-10).reverse();
    document.getElementById('ultimosMovimientos').innerHTML = ultimos.length === 0
        ? '<p style="color:var(--muted); font-size:13px;">Sin movimientos registrados.</p>'
        : ultimos.map(m => {
            const prod = APP.productos.find(p => p.sku === m.sku);
            const cls = m.esEntrada ? 'badge-green' : 'badge-red';
            return `<div style="display:flex; justify-content:space-between; align-items:center; padding:7px 0; border-bottom:1px solid var(--border); font-size:12px;">
                <div><span class="badge ${cls}" style="margin-right:6px;">${m.esEntrada ? '+' : '-'}${m.cantidad}</span>${prod?.nombre || m.sku}</div>
                <div style="color:var(--muted)">${m.sede}</div>
            </div>`;
        }).join('');

    const alertas = [];
    APP.productos.forEach(p => {
        APP.sedes.forEach(s => {
            const stock = InventoryModule.getStock(s, p.sku);
            if (stock < 0) alertas.push({ prod: p.nombre, sede: s, stock });
        });
    });
    document.getElementById('alertasStock').innerHTML = alertas.length === 0
        ? '<p style="color:#34d399; font-size:13px;">✓ No hay stocks negativos registrados.</p>'
        : alertas.map(a => `<div class="list-item"><span>${a.prod} — <strong>${a.sede}</strong></span><span class="badge badge-red">${a.stock}</span></div>`).join('');
}

// ═══════════════════════════════════════════════════
// ADMINISTRACIÓN DE CATÁLOGOS (ADMIN)
// ═══════════════════════════════════════════════════
function renderizarAdmin() {
    const listaSedes = document.getElementById('listaSedes');
    listaSedes.innerHTML = APP.sedes.map((s, i) => `
        <div class="list-item">
            <span>${s}</span>
            <button class="delete-btn" onclick="eliminarSede(${i})">×</button>
        </div>`).join('') || '<p style="color:var(--muted); font-size:12px;">No hay sedes configuradas.</p>';

    const listaProductos = document.getElementById('listaProductos');
    listaProductos.innerHTML = APP.productos.map((p, i) => `
        <div class="list-item">
            <span>${p.nombre} <span class="item-label">${p.sku}</span></span>
            <button class="delete-btn" onclick="eliminarProducto(${i})">×</button>
        </div>`).join('') || '<p style="color:var(--muted); font-size:12px;">No hay productos configurados.</p>';
}

function agregarSede() {
    const input = document.getElementById('nuevaSede');
    const nombre = input.value.trim();
    if (!nombre) return;
    if (APP.sedes.includes(nombre)) { toast('Esa sede ya existe', 'error'); return; }
    APP.sedes.push(nombre);
    StorageModule.guardar();
    AppCore.inicializarSelectores();
    renderizarAdmin();
    renderizarStock();
    input.value = '';
    toast(`Sede "${nombre}" agregada`, 'success');
}

function eliminarSede(idx) {
    const nombre = APP.sedes[idx];
    abrirModal('Eliminar sede', `¿Eliminar la sede "${nombre}"? Los movimientos históricos se conservarán pero no se podrán crear nuevos.`, () => {
        APP.sedes.splice(idx, 1);
        StorageModule.guardar();
        AppCore.inicializarSelectores();
        renderizarAdmin();
        renderizarStock();
        toast(`Sede eliminada`, 'warning');
    });
}

function agregarProducto() {
    const sku = document.getElementById('nuevoSku').value.trim().toUpperCase();
    const nombre = document.getElementById('nuevoNombre').value.trim();
    if (!sku || !nombre) { toast('Completa el SKU y el nombre', 'error'); return; }
    if (APP.productos.find(p => p.sku === sku)) { toast('Ese SKU ya existe', 'error'); return; }
    APP.productos.push({ sku, nombre, unidad: 'Unidades' });
    StorageModule.guardar();
    AppCore.inicializarSelectores();
    renderizarAdmin();
    document.getElementById('nuevoSku').value = '';
    document.getElementById('nuevoNombre').value = '';
    toast(`Producto "${nombre}" agregado`, 'success');
}

function eliminarProducto(idx) {
    const nombre = APP.productos[idx].nombre;
    abrirModal('Eliminar producto', `¿Eliminar "${nombre}" del catálogo? Los movimientos históricos se conservarán.`, () => {
        APP.productos.splice(idx, 1);
        StorageModule.guardar();
        AppCore.inicializarSelectores();
        renderizarAdmin();
        toast('Producto eliminado', 'warning');
    });
}

function confirmarLimpiarHistorial() {
    abrirModal('⚠️ Borrar historial completo', 'Esto eliminará TODOS los movimientos registrados permanentemente. ¿Deseas continuar?', () => {
        APP.historial = [];
        StorageModule.guardar();
        HistorialModule.renderizar();
        renderizarStock();
        renderizarDashboard();
        toast('Historial borrado', 'warning');
    });
}

// ═══════════════════════════════════════════════════
// RESPALDOS DE INFORMACIÓN (E/S)
// ═══════════════════════════════════════════════════
function exportarDatos() {
    if (APP.historial.length === 0) { toast('No hay registros que exportar', 'error'); return; }
    const blob = new Blob([JSON.stringify(APP, null, 2)], { type: 'application/json' });
    descargar(blob, `KARDEX_BELLATIN_${new Date().toISOString().slice(0,10)}.json`);
    toast('Archivo JSON exportado', 'success');
}

function exportarCSV() {
    if (APP.historial.length === 0) { toast('No hay registros que exportar', 'error'); return; }
    const cols = ['fecha','sede','sku','tipo','cantidad','esEntrada','documento','obs'];
    const header = cols.join(',');
    const rows = APP.historial.map(m => cols.map(c => `"${(m[c]??'').toString().replace(/"/g,'""')}"`).join(','));
    const csv = [header, ...rows].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
    descargar(blob, `KARDEX_BELLATIN_${new Date().toISOString().slice(0,10)}.csv`);
    toast('Archivo CSV exportado', 'success');
}

function descargar(blob, nombre) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = nombre;
    document.body.appendChild(a); a.click();
    document.body.removeChild(a); URL.revokeObjectURL(url);
}

function importarDatos(event) {
    const file = event.target.files[0];
    if (!file) return;
    const lector = new FileReader();
    lector.onload = function(e) {
        try {
            const datos = JSON.parse(e.target.result);
            abrirModal('Importar datos', 'Esto reemplazará el historial y configuración actual. ¿Proceder?', () => {
                if (Array.isArray(datos)) {
                    APP.historial = datos;
                } else {
                    Object.assign(APP, datos);
                }
                StorageModule.guardar();
                AppCore.inicializarSelectores();
                HistorialModule.renderizar();
                renderizarStock();
                renderizarDashboard();
                renderizarAdmin();
                toast('Datos importados con éxito', 'success');
            });
        } catch(err) {
            toast('Error al procesar el archivo JSON', 'error');
        }
        event.target.value = '';
    };
    lector.readAsText(file);
}

// ═══════════════════════════════════════════════════
// NOTIFICACIONES TOAST Y DIÁLOGOS MODALES
// ═══════════════════════════════════════════════════
function toast(msg, tipo = 'success') {
    const icons = { success: '✓', error: '✕', warning: '⚠' };
    const container = document.getElementById('toast');
    const el = document.createElement('div');
    el.className = `toast-item ${tipo}`;
    el.innerHTML = `<span>${icons[tipo]}</span><span>${msg}</span>`;
    container.appendChild(el);
    setTimeout(() => el.remove(), 3200);
}

let modalCallback = null;
function abrirModal(titulo, cuerpo, onConfirm) {
    document.getElementById('modalTitle').textContent = titulo;
    document.getElementById('modalBody').textContent = cuerpo;
    modalCallback = onConfirm;
    document.getElementById('modalConfirm').classList.add('open');
}
function cerrarModal() {
    document.getElementById('modalConfirm').classList.remove('open');
    modalCallback = null;
}
document.getElementById('modalConfirmBtn').onclick = function() {
    if (modalCallback) modalCallback();
    cerrarModal();
};
document.getElementById('modalConfirm').onclick = function(e) {
    if (e.target === this) cerrarModal();
};