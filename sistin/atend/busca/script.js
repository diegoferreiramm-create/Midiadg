const SCRIPT_URL = 'https://proxy-cors.diegoferreira-mm.workers.dev';

// ==================== CONFIGURAÇÃO DO FIREBASE ====================
const firebaseConfig = {
    apiKey: "AIzaSyC1QQRli6O-VUOvVbfcTZLkKqppX7EU6tI",
    authDomain: "meu-mini-sistema-push.firebaseapp.com",
    projectId: "meu-mini-sistema-push",
    storageBucket: "meu-mini-sistema-push.firebasestorage.app",
    messagingSenderId: "823838883672",
    appId: "1:823838883672:web:9f9db81040e4960c6eef2d"
};

let messaging = null;
const vapidKey = "BJQXCKiHjbjZtvBdbOWGRCZkAtkN7rUM3ItbQS8gAwbZhrUJL3F-KFbwV8XloJTVKICpfo0yt0exphTf7HwL8XY";
let processandoConsulta = false;
let notificacaoAutorizada = false;

try {
    if (typeof firebase !== 'undefined') {
        if (!firebase.apps.length) {
            firebase.initializeApp(firebaseConfig);
        }
        if (typeof firebase.messaging === 'function') {
            messaging = firebase.messaging();
        }
    }
} catch (firebaseInitErr) {
    console.warn("⚠️ Firebase Messaging não disponível neste ambiente:", firebaseInitErr);
    messaging = null;
}

// ==================== BLOQUEIO OBRIGATÓRIO DE NOTIFICAÇÃO AO ABRIR ====================
function atualizarEstadoBloqueioConsulta(liberado) {
    notificacaoAutorizada = Boolean(liberado);
    const searchForm = document.getElementById('searchForm');
    if (!searchForm) return;

    const campos = searchForm.querySelectorAll('input, button, select, textarea');
    campos.forEach((el) => {
        el.disabled = !notificacaoAutorizada;
    });
    searchForm.style.opacity = notificacaoAutorizada ? '1' : '0.45';
    searchForm.style.pointerEvents = notificacaoAutorizada ? 'auto' : 'none';
}

function exibirBloqueioObrigatorioNotificacoes() {
    return new Promise((resolve) => {
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            atualizarEstadoBloqueioConsulta(true);
            resolve(true);
            return;
        }

        atualizarEstadoBloqueioConsulta(false);

        const existente = document.getElementById('bloqueioObrigatorioPush');
        if (existente) existente.remove();

        const bloqueadoNoNavegador = typeof Notification !== 'undefined' && Notification.permission === 'denied';

        const overlay = document.createElement('div');
        overlay.id = 'bloqueioObrigatorioPush';
        overlay.style.cssText = [
            'position:fixed',
            'inset:0',
            'background:rgba(15,23,42,0.88)',
            'backdrop-filter:blur(3px)',
            'display:flex',
            'align-items:center',
            'justify-content:center',
            'z-index:999999',
            'padding:16px'
        ].join(';');

        overlay.innerHTML = `
            <div style="background:#ffffff;color:#111827;max-width:410px;width:100%;border-radius:18px;padding:24px;box-shadow:0 25px 65px rgba(0,0,0,0.45);text-align:center;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
                <div style="font-size:2.6rem;margin-bottom:10px;">🔔</div>
                <h3 style="margin:0 0 10px 0;font-size:1.2rem;color:#0f172a;">Permissão de Notificação Obrigatória</h3>
                <p id="textoBloqueioPush" style="margin:0 0 18px 0;font-size:0.92rem;line-height:1.5;color:#374151;">
                    ${bloqueadoNoNavegador
                        ? 'As notificações estão bloqueadas para este site no navegador. Abra as configurações do site na barra de endereço, mude <strong>Notificações</strong> para <strong>Permitir</strong> e clique em <strong>Autorizar Notificações</strong> para liberar a consulta.'
                        : 'Para consultar os dados, é obrigatório aceitar e ativar as notificações neste aparelho. Clique em <strong>Autorizar Notificações</strong>.'
                    }
                </p>
                <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
                    <button type="button" id="btnFecharSemAutorizar" style="flex:1;min-width:130px;padding:12px;border:1px solid #cbd5e1;background:#f8fafc;color:#334155;border-radius:10px;font-weight:600;cursor:pointer;">
                        Fechar / Bloquear
                    </button>
                    <button type="button" id="btnAutorizarPushObrigatorio" style="flex:1.4;min-width:160px;padding:12px;border:none;background:#16a34a;color:#ffffff;border-radius:10px;font-weight:700;cursor:pointer;">
                        Autorizar Notificações
                    </button>
                </div>
            </div>
        `;

        document.body.appendChild(overlay);

        const btnFechar = document.getElementById('btnFecharSemAutorizar');
        const btnAutorizar = document.getElementById('btnAutorizarPushObrigatorio');
        const textoEl = document.getElementById('textoBloqueioPush');

        btnFechar.addEventListener('click', () => {
            atualizarEstadoBloqueioConsulta(false);
            if (textoEl) {
                textoEl.innerHTML = '<strong style="color:#dc2626;">Consulta bloqueada:</strong> você precisa permitir as notificações no navegador para consultar.';
            }
        });

        btnAutorizar.addEventListener('click', async () => {
            try {
                if (typeof Notification === 'undefined') {
                    atualizarEstadoBloqueioConsulta(false);
                    return;
                }

                let permissao = Notification.permission;
                if (permissao !== 'granted') {
                    permissao = await Notification.requestPermission();
                }

                if (permissao === 'granted') {
                    atualizarEstadoBloqueioConsulta(true);
                    overlay.remove();
                    resolve(true);
                } else {
                    atualizarEstadoBloqueioConsulta(false);
                    if (textoEl) {
                        textoEl.innerHTML = '<strong style="color:#dc2626;">Permissão não concedida.</strong> Ative as notificações nas configurações do navegador e clique novamente em <strong>Autorizar Notificações</strong> para liberar a consulta.';
                    }
                }
            } catch (err) {
                console.error("❌ Erro ao solicitar permissão de notificação:", err);
                atualizarEstadoBloqueioConsulta(false);
            }
        });
    });
}

// ==================== FUNÇÃO DE PUSH ====================
async function obterServiceWorkerAtivo() {
    if (!('serviceWorker' in navigator)) return null;
    try {
        await navigator.serviceWorker.register('/firebase-messaging-sw.js');
        return await navigator.serviceWorker.ready;
    } catch (swErr) {
        console.warn("⚠️ Falha ao preparar Service Worker:", swErr);
        return null;
    }
}

async function registrarPush(cpfDoAluno) {
    try {
        if (!messaging || typeof Notification === 'undefined') return false;

        if (Notification.permission !== 'granted') {
            const liberado = await exibirBloqueioObrigatorioNotificacoes();
            if (!liberado) return false;
        }

        const swReg = await obterServiceWorkerAtivo();
        const tokenOptions = swReg
            ? { vapidKey: vapidKey, serviceWorkerRegistration: swReg }
            : { vapidKey: vapidKey };

        const currentToken = await messaging.getToken(tokenOptions);
        if (currentToken) {
            console.log("Token gerado:", currentToken);
            const urlFinal = `${SCRIPT_URL}?action=salvarTokenPush&cpf=${encodeURIComponent(cpfDoAluno)}&token=${encodeURIComponent(currentToken)}`;
            const response = await fetch(urlFinal);
            const data = await response.json().catch(() => ({}));
            if (data.success) {
                console.log("✅ Token salvo na coluna AB!");
            } else {
                console.warn("⚠️ Resposta ao salvar token:", data);
            }
        }
        return true;
    } catch (err) {
        console.error("❌ Erro no processo de push:", err);
        return false;
    }
}

// ==================== FUNÇÕES GLOBAIS DE FORMATAÇÃO ====================
function formatarCPF(cpf) {
    if (!cpf) return '---';
    const cpfLimpo = cpf.toString().replace(/[^\d]/g, '');
    if (cpfLimpo.length === 11) {
        return cpfLimpo.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
    }
    return cpf;
}
 
function formatarDataInput(data) {
    if (!data) return '';
    // Remove tudo que não é número
    let numeros = data.toString().replace(/\D/g, '');
    if (numeros.length > 8) numeros = numeros.slice(0, 8);
    
    // Aplica as barras
    if (numeros.length >= 5) {
        return numeros.slice(0, 2) + '/' + numeros.slice(2, 4) + '/' + numeros.slice(4, 8);
    } else if (numeros.length >= 3) {
        return numeros.slice(0, 2) + '/' + numeros.slice(2, 4);
    } else if (numeros.length >= 2) {
        return numeros.slice(0, 2);
    }
    return numeros;
}

function limparCPF(cpf) {
    return (cpf || '').toString().replace(/[^\d]/g, '');
}

function formatarData(data) {
    if (!data || data === 'Não informado') return data;
    if (typeof data === 'string' && data.match(/^\d{4}-\d{2}-\d{2}$/)) {
        const [ano, mes, dia] = data.split('-');
        return `${dia}/${mes}/${ano}`;
    }
    return data;
}

// URL para BUSCA (GET) e ENVIO (POST) - TUDO pelo Worker


// ==================== FUNÇÕES DE INTERFACE ====================

const hideResult = () => {
    const el = document.getElementById('resultArea');
    if (el) el.style.display = 'none';
};

const showResult = () => {
    const el = document.getElementById('resultArea');
    if (el) {
        el.style.display = 'block';
        el.scrollIntoView({ behavior: 'smooth' });
    }
};

const showLoading = () => {
    const el = document.getElementById('loadingOverlay');
    if (el) el.style.display = 'flex';
};

const hideLoading = () => {
    const el = document.getElementById('loadingOverlay');
    if (el) el.style.display = 'none';
};

const showToast = (message, type) => {
    const toast = document.getElementById('toastMessage');
    if (!toast) return;
    toast.textContent = message;
    toast.className = `toast-message ${type || 'error'}`;
    toast.style.display = 'block';
    toast.style.opacity = '1';
    setTimeout(() => {
        toast.style.opacity = '0';
        setTimeout(() => toast.style.display = 'none', 300);
    }, 5000);
};

// ==================== COMUNICAÇÃO COM O SERVIDOR ====================

async function buscarDados(cpf, dataNasc) {
    const cpfLimpo = limparCPF(cpf);
    console.log('Buscando via Worker:', SCRIPT_URL);
    
    try {
        // ✅ ADICIONA O action=buscarCarteiraPorCPFeData
        const urlGet = `${SCRIPT_URL}?cpf=${encodeURIComponent(cpfLimpo)}&dataNascimento=${encodeURIComponent(dataNasc)}&action=buscarCarteiraPorCPFeData`;
        console.log('URL:', urlGet);
        
        const responseGet = await fetch(urlGet, { method: 'GET' });
        const text = await responseGet.text();
        
        console.log('Resposta bruta:', text);
        
        try {
            return JSON.parse(text);
        } catch(e) {
            console.log('Resposta não é JSON:', text);
            return { success: false, message: 'Erro no servidor: resposta inválida' };
        }
    } catch (error) {
        console.error('Erro:', error);
        throw error;
    }
}
// ==================== EXIBIR RESULTADO (CORRIGIDA) ====================

function exibirResultado(result) {
    const container = document.getElementById('resultContent');
    if (!container) return;
    
    if (!result || !result.success || !result.data) {
        container.innerHTML = `
            <div style="text-align:center; padding: 20px;">
                <span style="font-size: 3rem;">⚠️</span>
                <h3 style="color: #ef476f;">Nenhum registro encontrado</h3>
                <p>${(result && result.message) || 'Verifique se o CPF e a Data de Nascimento estão corretos.'}</p>
            </div>
        `;
        return;
    }
    
    const d = result.data;
    const formatValue = (value) => (!value || value === '' || value === 'Não informado') ? '---' : value;
    
    const statusIndeferido = d.status === 'Solicitação Indeferida pela ARCE' || 
                              d.status === 'Solicitação Indeferida na Entidade Estudantil';
    
    const botaoEnviarDocs = statusIndeferido ? `
        <button id="btnEnviarDocs" style="width:100%; padding:12px; background:#e67e22; color:white; border:none; border-radius:8px; cursor:pointer; margin-bottom:10px;">
            📎 Enviar Documentos Pendentes
        </button>
    ` : '';
    
    container.innerHTML = `
        <div class="dados-usuario">
            <div style="background: #f0f7ff; padding: 15px; border-radius: 10px; margin-bottom: 15px;">
                <h3 style="margin: 0 0 10px 0; color: #0056b3;">👤 Dados Pessoais</h3>
                <div class="info-row"><div class="info-label">CPF:</div><div class="info-value"><strong>${formatarCPF(d.cpf)}</strong></div></div>
                <div class="info-row"><div class="info-label">Nome:</div><div class="info-value">${formatValue(d.nome)}</div></div>
                <div class="info-row"><div class="info-label">Nascimento:</div><div class="info-value">${formatValue(d.nascimento)}</div></div>
                <div class="info-row"><div class="info-label">Município:</div><div class="info-value">${formatValue(d.municipio)}</div></div>
                <div class="info-row"><div class="info-label">Telefone:</div><div class="info-value">${formatValue(d.telefone)}</div></div>
                <div class="info-row"><div class="info-label">Via:</div><div class="info-value">${formatValue(d.via)}</div></div>
                <div class="info-row"><div class="info-label">Data Solicitação:</div><div class="info-value">${formatValue(d.data)}</div></div>
            </div>
            
            <div style="background: #fff8f0; padding: 15px; border-radius: 10px; margin-bottom: 15px;">
                <h3 style="margin: 0 0 10px 0; color: #e67e22;">📊 Status do Processo</h3>
                <div class="info-row"><div class="info-label">Status:</div><div class="info-value"><span class="status-badge ${d.status === 'Aprovado' ? 'status-ok' : 'status-error'}">${formatValue(d.status)}</span></div></div>
                <div class="info-row"><div class="info-label">Data Status:</div><div class="info-value">${formatValue(d.dataStatus)}</div></div>
                <div class="info-row"><div class="info-label">Motivo:</div><div class="info-value">${formatValue(d.motivo)}</div></div>
                <div class="info-row"><div class="info-label">Prazo para Conserto:</div><div class="info-value">${formatValue(d.prazo)} dias corridos</div></div>
                <div class="info-row"><div class="info-label">Nº Carteira:</div><div class="info-value">${formatValue(d.numeroCarteira)}</div></div>
            </div>
            
            <div style="margin-top: 25px;">
                ${botaoEnviarDocs}
                <div style="display: flex; gap: 10px; flex-wrap: wrap;">
                    <button onclick="window.print()" style="flex:1; padding:12px; background:#4361ee; color:white; border:none; border-radius:8px; cursor:pointer;">🖨️ Imprimir</button>
                    <button onclick="location.reload()" style="flex:1; padding:12px; background:#edf2f4; color:#2b2d42; border:none; border-radius:8px; cursor:pointer;">🔍 Nova Consulta</button>
                </div>
            </div>
        </div>
    `;
    
    if (statusIndeferido) {
        document.getElementById('btnEnviarDocs')?.addEventListener('click', () => {
            // GARANTE QUE O MOTIVO VAI JUNTO
            const dadosCompletos = {
                cpf: d.cpf || '',
                nome: d.nome || '',
                status: d.status || '',
                nascimento: d.nascimento || '',
                motivo: d.motivo || '' // <--- GARANTE O MOTIVO
            };
            abrirFormularioDocumentos(dadosCompletos);
        });
    }
}

// ==================== ESCREVER NA NOVA ABA ====================

function escreverNaNovaAba(novaAba, result) {
    if (!result || !result.success || !result.data) {
        novaAba.document.write(`
            <!DOCTYPE html>
            <html>
            <head>
                <title>Consulta - Não Encontrado</title>
                <meta charset="UTF-8">
                <link rel="stylesheet" href="style.css">
            </head>
            <body>
                <div class="container">
                    <div class="header">
                        <h1>📋 Consulta de Beneficiários</h1>
                    </div>
                    <div class="form-card" style="text-align:center; padding: 40px;">
                        <span style="font-size: 3rem;">⚠️</span>
                        <h3 style="color: #ef476f;">Nenhum registro encontrado</h3>
                        <p>${(result && result.message) || 'Verifique os dados informados.'}</p>
                        <button onclick="window.close()" style="margin-top:20px; padding:12px 24px; background:#4361ee; color:white; border:none; border-radius:8px; cursor:pointer;">Fechar</button>
                    </div>
                </div>
            </body>
            </html>
        `);
        novaAba.document.close();
        return;
    }
    
    const d = result.data;
    const formatValue = (value) => {
        if (!value || value === '' || value === 'Não informado') return '---';
        return value;
    };
    
    // Verifica se o status é indeferido
    const statusIndeferido = d.status === 'Solicitação Indeferida pela ARCE' || 
                              d.status === 'Solicitação Indeferida na Entidade Estudantil';
    
    const botaoEnviarDocs = statusIndeferido ? `
        <button id="btnEnviarDocsNovaAba" style="width:100%; padding:12px; background:#e67e22; color:white; border:none; border-radius:8px; cursor:pointer; margin-bottom:10px;">
            📎 Enviar Documentos Pendentes
        </button>
    ` : '';
    
    novaAba.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>Consulta - ${formatValue(d.nome)}</title>
            <meta charset="UTF-8">
            <link rel="stylesheet" href="style.css">
        </head>
        <body>
            <div class="container">
                <div class="header">
                    <h1>📋 Dados do Beneficiário</h1>
                    <p>Consulta realizada em ${new Date().toLocaleDateString('pt-BR')}</p>
                </div>
                <div class="form-card">
                    <div class="dados-usuario">
                        <div style="background: #f0f7ff; padding: 15px; border-radius: 10px; margin-bottom: 15px;">
                            <h3 style="margin: 0 0 10px 0; color: #0056b3;">👤 Dados Pessoais</h3>
                            <div class="info-row"><div class="info-label">CPF:</div><div class="info-value"><strong>${formatarCPF(d.cpf)}</strong></div></div>
                            <div class="info-row"><div class="info-label">Nome:</div><div class="info-value">${formatValue(d.nome)}</div></div>
                            <div class="info-row"><div class="info-label">Nascimento:</div><div class="info-value">${formatValue(d.nascimento)}</div></div>
                            <div class="info-row"><div class="info-label">Município:</div><div class="info-value">${formatValue(d.municipio)}</div></div>
                            <div class="info-row"><div class="info-label">Telefone:</div><div class="info-value">${formatValue(d.telefone)}</div></div>
                            <div class="info-row"><div class="info-label">Via:</div><div class="info-value">${formatValue(d.via)}</div></div>
                            <div class="info-row"><div class="info-label">Data Solicitação:</div><div class="info-value">${formatValue(d.data)}</div></div>
                        </div>
                        
                        <div style="background: #fff8f0; padding: 15px; border-radius: 10px; margin-bottom: 15px;">
                            <h3 style="margin: 0 0 10px 0; color: #e67e22;">📊 Status do Processo</h3>
                            <div class="info-row"><div class="info-label">Status:</div><div class="info-value"><span class="status-badge ${d.status === 'Aprovado' ? 'status-ok' : 'status-error'}">${formatValue(d.status)}</span></div></div>
                            <div class="info-row"><div class="info-label">Motivo:</div><div class="info-value">${formatValue(d.motivo)}</div></div>
                            <div class="info-row"><div class="info-label">Data Status:</div><div class="info-value">${formatValue(d.dataStatus)}</div></div>
                            <div class="info-row">
                                <div class="info-label">Prazo para Conserto:</div>
                                <div class="info-value">
                                    ${formatValue(d.prazo)} dias corridos
                                </div>
                            </div>
                            <div class="info-row"><div class="info-label">Nº Carteira:</div><div class="info-value">${formatValue(d.numeroCarteira)}</div></div>
                        </div>
                        
                        <div style="margin-top: 25px;">
                            ${botaoEnviarDocs}
                            <div style="display: flex; gap: 10px;">
                                <button onclick="window.print()" style="flex:1; padding:12px; background:#4361ee; color:white; border:none; border-radius:8px; cursor:pointer;">🖨️ Imprimir</button>
                                <button onclick="window.close()" style="flex:1; padding:12px; background:#6c757d; color:white; border:none; border-radius:8px; cursor:pointer;">❌ Fechar</button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
            
            <script>
                // Adiciona event listener para o botão de enviar documentos
                const btnEnviar = document.getElementById('btnEnviarDocsNovaAba');
                if (btnEnviar) {
                    btnEnviar.addEventListener('click', function() {
                        // Fecha a aba atual e abre o formulário
                        window.close();
                        window.opener.abrirFormularioDocumentos(${JSON.stringify(d)});
                    });
                }
            </script>
        </body>
        </html>
    `);
    novaAba.document.close();
}

// ==================== ABRE O FORMULÁRIO EXTERNO ====================

function abrirFormularioDocumentos(dadosUsuario) {
    const url = 'https://www.midiadg.com.br/sistin/atend/busca/envio.html?' + 
                'cpf=' + encodeURIComponent(dadosUsuario.cpf || '') + 
                '&nome=' + encodeURIComponent(dadosUsuario.nome || '') + 
                '&status=' + encodeURIComponent(dadosUsuario.status || '') + 
                '&nascimento=' + encodeURIComponent(dadosUsuario.nascimento || '') +
                '&motivo=' + encodeURIComponent(dadosUsuario.motivo || ''); // <--- ADICIONADO
    window.open(url, '_blank');
}

function gerarHTMLFormularioOriginal(dadosUsuario) {
    // TODO o seu HTML original, apenas com um botão de fechar adicionado
    return `
        <!DOCTYPE html>
        <html>
        <head>
            <title>Envio de Documentos</title>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=yes">
            <style>
                * { margin: 0; padding: 0; box-sizing: border-box; }
                
                body {
                    font-family: -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
                    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                    padding: 16px;
                    min-height: 100vh;
                }
                
                .container {
                    max-width: 500px;
                    margin: 0 auto;
                    background: white;
                    border-radius: 20px;
                    overflow: hidden;
                    box-shadow: 0 10px 40px rgba(0,0,0,0.2);
                }
                
                .header {
                    background: linear-gradient(135deg, #e67e22, #f39c12);
                    color: white;
                    padding: 16px;
                    text-align: center;
                    position: relative;
                }
                
                .header h1 { font-size: 1.3rem; margin-bottom: 4px; }
                .header p { font-size: 0.75rem; opacity: 0.9; }
                
                .btn-fechar {
                    position: absolute;
                    top: 10px;
                    right: 20px;
                    background: none;
                    border: none;
                    color: white;
                    font-size: 24px;
                    cursor: pointer;
                }
                
                .content { padding: 16px; }
                
                .info-box {
                    background: #f0f7ff;
                    padding: 12px;
                    border-radius: 12px;
                    margin-bottom: 16px;
                    font-size: 0.85rem;
                }
                
                .info-box p { margin-bottom: 4px; }
                .info-box strong { color: #e67e22; }
                
                .form-group { margin-bottom: 16px; }
                
                label {
                    display: block;
                    font-weight: 600;
                    margin-bottom: 6px;
                    font-size: 0.85rem;
                    color: #333;
                }
                
                input[type="file"] {
                    width: 100%;
                    padding: 10px;
                    border: 2px dashed #ddd;
                    border-radius: 10px;
                    background: #fafafa;
                    font-size: 0.8rem;
                }
                
                .camera-area {
                    background: #000;
                    border-radius: 16px;
                    overflow: hidden;
                }
                
                .video-wrapper {
                    position: relative;
                    width: 100%;
                    background: #000;
                }
                
                video {
                    width: 100%;
                    height: auto;
                    display: block;
                    transform: scaleX(-1);
                }
                
                .face-oval {
                    position: absolute;
                    top: 50%;
                    left: 50%;
                    transform: translate(-50%, -50%);
                    width: 180px;
                    height: 220px;
                    border: 3px solid #27ae60;
                    border-radius: 50%;
                    pointer-events: none;
                    box-shadow: 0 0 0 999px rgba(0,0,0,0.5);
                    display: none;
                }
                
                .face-oval.show { display: block; }
                
                .status {
                    margin-top: 10px;
                    padding: 10px;
                    border-radius: 10px;
                    font-size: 0.8rem;
                    text-align: center;
                    font-weight: 500;
                }
                
                .status-success { background: #d4edda; color: #155724; }
                .status-warning { background: #fff3cd; color: #856404; }
                .status-error { background: #f8d7da; color: #721c24; }
                .status-info { background: #cce5ff; color: #004085; }
                
                button {
                    border: none;
                    border-radius: 12px;
                    padding: 12px;
                    font-size: 0.9rem;
                    font-weight: 600;
                    cursor: pointer;
                }
                
                .btn-camera {
                    background: #2c3e50;
                    color: white;
                    margin-top: 10px;
                    width: 100%;
                }
                
                .btn-capture {
                    background: #27ae60;
                    color: white;
                    margin-top: 10px;
                    width: 100%;
                }
                
                .btn-submit {
                    width: 100%;
                    background: linear-gradient(135deg, #e67e22, #f39c12);
                    color: white;
                    margin-top: 16px;
                }
                
                .btn-submit:disabled {
                    opacity: 0.5;
                    cursor: not-allowed;
                }
                
                .preview {
                    margin-top: 12px;
                    text-align: center;
                    padding: 8px;
                    background: #f5f5f5;
                    border-radius: 10px;
                }
                
                .preview img {
                    max-width: 80px;
                    border-radius: 12px;
                    border: 3px solid #27ae60;
                }
                
                canvas { display: none; }
                
                .loading {
                    position: fixed;
                    top: 0;
                    left: 0;
                    right: 0;
                    bottom: 0;
                    background: rgba(0,0,0,0.9);
                    display: flex;
                    justify-content: center;
                    align-items: center;
                    flex-direction: column;
                    z-index: 1000;
                }
                
                .spinner {
                    width: 45px;
                    height: 45px;
                    border: 4px solid #f3f3f3;
                    border-top: 4px solid #e67e22;
                    border-radius: 50%;
                    animation: spin 1s linear infinite;
                }
                
                @keyframes spin {
                    0% { transform: rotate(0deg); }
                    100% { transform: rotate(360deg); }
                }
                
                .hidden { display: none; }
                
                .button-group { padding: 12px; background: #1a1a2e; }
                
                .info-text {
                    background: #e9ecef;
                    padding: 8px;
                    border-radius: 8px;
                    font-size: 0.7rem;
                    text-align: center;
                    margin-top: 8px;
                }
                
                .opcional-badge {
                    display: inline-block;
                    background: #6c757d;
                    color: white;
                    font-size: 0.65rem;
                    padding: 2px 8px;
                    border-radius: 20px;
                    margin-left: 8px;
                    vertical-align: middle;
                }
            </style>
        </head>
        <body>
            <div class="container">
                <div class="header">
                    <h1>📎 Envio de Documentos</h1>
                    <p>Regularize sua situação</p>
                    <button id="fecharModal" class="btn-fechar">&times;</button>
                </div>
                
                <div class="content">
                    <div class="info-box">
                        <p><strong>👤 Nome:</strong> ${dadosUsuario.nome}</p>
                        <p><strong>📄 CPF:</strong> ${dadosUsuario.cpf}</p>
                        <p><strong>📊 Status:</strong> ${dadosUsuario.status}</p>
                        <p><strong>💬 Motivo:</strong> ${dadosUsuario.motivo || 'Documentação pendente'}</p>
                    </div>
                    
                    <form id="formDocs">
                        <div class="form-group">
                            <label>📄 Declaração de Ensino</label>
                            <input type="file" id="doc1" accept=".pdf,.jpg,.jpeg,.png">
                        </div>
                        
                        <div class="form-group">
                            <label>🏠 Comprovante de Residência</label>
                            <input type="file" id="doc2" accept=".pdf,.jpg,.jpeg,.png">
                        </div>
                        
                        <div class="form-group">
                            <label>🆔 Foto do CPF</label>
                            <input type="file" id="doc3" accept=".jpg,.jpeg,.png">
                        </div>
                        
                        <div class="form-group" id="grupoResp">
                            <label>👨‍👩‍👧 Documento do Responsável</label>
                            <input type="file" id="doc4" accept=".pdf,.jpg,.jpeg,.png">
                        </div>
                        
                        <div class="form-group">
                            <label>🤳 Selfie <span class="opcional-badge">Opcional</span></label>
                            <div class="camera-area">
                                <div class="video-wrapper">
                                    <video id="video" autoplay playsinline></video>
                                    <div id="faceOval" class="face-oval"></div>
                                </div>
                                <canvas id="canvas"></canvas>
                                <div class="button-group">
                                    <button type="button" id="btnCamera" class="btn-camera">📷 Abrir Câmera</button>
                                    <button type="button" id="btnFoto" class="btn-capture hidden">📸 Tirar Selfie</button>
                                </div>
                                <div id="statusMsg" class="status hidden"></div>
                                <div id="preview" class="preview hidden"></div>
                                <input type="hidden" id="selfieData">
                            </div>
                            <div class="info-text">
                                💡 Opcional: Tire uma selfie para agilizar a análise | Fundo claro | Rosto na moldura
                            </div>
                        </div>
                        
                        <button type="submit" id="submitBtn" class="btn-submit">📤 Enviar Documentos</button>
                    </form>
                    
                    <div id="resultMsg"></div>
                </div>
            </div>
            
            <script id="formScript">
                (function() {
                    const video = document.getElementById('video');
                    const canvas = document.getElementById('canvas');
                    const btnCamera = document.getElementById('btnCamera');
                    const btnFoto = document.getElementById('btnFoto');
                    const faceOval = document.getElementById('faceOval');
                    const statusDiv = document.getElementById('statusMsg');
                    const previewDiv = document.getElementById('preview');
                    const selfieInput = document.getElementById('selfieData');
                    const submitBtn = document.getElementById('submitBtn');
                    let stream = null;
                    let selfieTirada = false;
                    
                    // Verificar menor de idade
                    const nascimento = '${dadosUsuario.nascimento}';
                    let anoNasc = 0;
                    if (nascimento.includes('/')) {
                        anoNasc = parseInt(nascimento.split('/')[2]);
                    } else if (nascimento.includes('-')) {
                        anoNasc = parseInt(nascimento.split('-')[0]);
                    }
                    const idade = new Date().getFullYear() - anoNasc;
                    if (idade >= 18) {
                        const grupo = document.getElementById('grupoResp');
                        if (grupo) grupo.style.display = 'none';
                    }
                    
                    function melhorarQualidadeImagem(ctx, width, height) {
                        const imageData = ctx.getImageData(0, 0, width, height);
                        const data = imageData.data;
                        for (let i = 0; i < data.length; i += 4) {
                            data[i] = Math.min(255, data[i] * 1.1);
                            data[i+1] = Math.min(255, data[i+1] * 1.1);
                            data[i+2] = Math.min(255, data[i+2] * 1.1);
                        }
                        ctx.putImageData(imageData, 0, 0);
                    }
                    
                    btnCamera.addEventListener('click', async () => {
                        try {
                            stream = await navigator.mediaDevices.getUserMedia({ 
                                video: { 
                                    facingMode: 'user',
                                    width: { ideal: 1280 },
                                    height: { ideal: 720 }
                                } 
                            });
                            video.srcObject = stream;
                            video.style.display = 'block';
                            faceOval.classList.add('show');
                            btnCamera.classList.add('hidden');
                            btnFoto.classList.remove('hidden');
                            statusDiv.classList.remove('hidden');
                            statusDiv.className = 'status status-info';
                            statusDiv.innerHTML = '🎯 Posicione o rosto na moldura (opcional)';
                            await new Promise(r => setTimeout(r, 500));
                        } catch(err) {
                            statusDiv.className = 'status status-error';
                            statusDiv.innerHTML = '❌ Erro na câmera: ' + err.message;
                            statusDiv.classList.remove('hidden');
                        }
                    });
                    
                    btnFoto.addEventListener('click', () => {
                        const ctx = canvas.getContext('2d');
                        const targetWidth = 1024;
                        const targetHeight = 768;
                        canvas.width = targetWidth;
                        canvas.height = targetHeight;
                        ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
                        melhorarQualidadeImagem(ctx, targetWidth, targetHeight);
                        const fotoData = canvas.toDataURL('image/jpeg', 0.85);
                        selfieInput.value = fotoData;
                        previewDiv.classList.remove('hidden');
                        previewDiv.innerHTML = '<img src="' + fotoData + '" alt="selfie"><p style="margin-top:5px; font-size:12px; color:#27ae60;">✅ Selfie capturada!</p>';
                        statusDiv.className = 'status status-success';
                        statusDiv.innerHTML = '✅ Selfie capturada! (opcional)';
                        selfieTirada = true;
                        submitBtn.disabled = false;
                        if (stream) {
                            stream.getTracks().forEach(track => track.stop());
                            video.style.display = 'none';
                        }
                        btnFoto.classList.add('hidden');
                        faceOval.classList.remove('show');
                        btnCamera.classList.remove('hidden');
                        btnCamera.innerHTML = '📷 Reabrir Câmera';
                    });
                    
                    submitBtn.disabled = false;
                    
                    document.getElementById('formDocs').addEventListener('submit', async (e) => {
                        e.preventDefault();
                        const resultDiv = document.getElementById('resultMsg');
                        resultDiv.innerHTML = '<div class="loading"><div class="spinner"></div><p style="color:white; margin-top:12px">Enviando documentos...</p></div>';
                        
                        const lerArquivo = (file) => {
                            return new Promise((resolve) => {
                                if (!file || !file.name) { resolve(null); return; }
                                const reader = new FileReader();
                                reader.onload = (e) => resolve({ base64: e.target.result, nome: file.name });
                                reader.readAsDataURL(file);
                            });
                        };
                        
                        const doc1 = await lerArquivo(document.getElementById('doc1').files[0]);
                        const doc2 = await lerArquivo(document.getElementById('doc2').files[0]);
                        const doc3 = await lerArquivo(document.getElementById('doc3').files[0]);
                        const doc4 = await lerArquivo(document.getElementById('doc4').files[0]);
                        
                        const arquivos = [];
                        if (doc1) arquivos.push({ ...doc1, tipo: 'declaracao_ensino' });
                        if (doc2) arquivos.push({ ...doc2, tipo: 'comprovante_residencia' });
                        if (doc3) arquivos.push({ ...doc3, tipo: 'cpf_documento' });
                        if (doc4) arquivos.push({ ...doc4, tipo: 'documento_responsavel' });
                        
                        if (arquivos.length === 0 && !selfieInput.value) {
                            resultDiv.innerHTML = '<div class="loading"><div style="background:white; padding:20px; border-radius:16px; text-align:center"><span style="font-size:3rem">⚠️</span><p style="margin-top:12px">Anexe pelo menos um documento ou selfie</p><button onclick="location.reload()" style="margin-top:16px; padding:10px 20px; background:#e67e22; color:white; border:none; border-radius:10px">Voltar</button></div></div>';
                            return;
                        }
                        
                        const dados = {
                            cpf: '${dadosUsuario.cpf}',
                            nome: '${dadosUsuario.nome}',
                            status: '${dadosUsuario.status}',
                            selfie: selfieInput.value || '',
                            arquivos: arquivos
                        };
                        
                        try {
                            const dadosEnvio = {
                                acao: 'enviar_documentos',
                                cpf: '${dadosUsuario.cpf}',
                                nome: '${dadosUsuario.nome}',
                                status: '${dadosUsuario.status}',
                                selfie: selfieInput.value || '',
                                arquivos: arquivos
                            };

                            const resp = await fetch('${SCRIPT_URL}', {
                                method: 'POST',
                                mode: 'cors',  // 👈 ADICIONE ESTA LINHA
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify(dadosEnvio)
                            });
                            const res = await resp.json();
                            console.log('Resposta:', res);
                            
                            if (res.success) {
                                resultDiv.innerHTML = '<div class="loading" style="background:rgba(0,0,0,0.9)"><div style="background:white; padding:24px; border-radius:16px; text-align:center; max-width:280px"><span style="font-size:3rem">✅</span><p style="margin-top:12px; font-weight:600">Documentos enviados!</p><button onclick="document.getElementById(\\'modalDocumentos\\').remove(); location.reload();" style="margin-top:16px; padding:10px 24px; background:#27ae60; color:white; border:none; border-radius:10px">Fechar</button></div></div>';
                            } else {
                                resultDiv.innerHTML = '<div class="loading"><div style="background:white; padding:24px; border-radius:16px; text-align:center"><span style="font-size:3rem">❌</span><p style="margin-top:12px; color:#ef476f">Erro: ' + (res.message || 'Erro desconhecido') + '</p><button onclick="location.reload()" style="margin-top:16px; padding:10px 20px; background:#e67e22; color:white; border:none; border-radius:10px">Tentar novamente</button></div></div>';
                            }
                        } catch(err) {
                            console.error('Erro detalhado:', err);
                            resultDiv.innerHTML = '<div class="loading"><div style="background:white; padding:24px; border-radius:16px; text-align:center"><span style="font-size:3rem">❌</span><p style="margin-top:12px; color:#ef476f">Erro de conexão: ' + err.message + '</p><button onclick="location.reload()" style="margin-top:16px; padding:10px 20px; background:#e67e22; color:white; border:none; border-radius:10px">Tentar novamente</button></div></div>';
                        }
                    });
                })();
            </script>
        </body>
        </html>
    `;
}

// ==================== EVENTOS ====================

document.addEventListener('DOMContentLoaded', async function() {
    const searchForm = document.getElementById('searchForm');
    const cpfInput = document.getElementById('cpf');
    const btnFechar = document.getElementById('btnFechar');
    const dataInput = document.getElementById('dataNascimento');

    // Já bloqueia o formulário ao abrir e exige permissão de notificação
    atualizarEstadoBloqueioConsulta(false);
    await exibirBloqueioObrigatorioNotificacoes();

    if (dataInput) {
        // Para PC e celular
        dataInput.addEventListener('input', function(e) {
            let valor = e.target.value;
            let apenasNumeros = valor.replace(/\D/g, '');
            if (apenasNumeros.length <= 8) {
                e.target.value = formatarDataInput(apenasNumeros);
            }
        });
        
        // Especificamente para celular
        dataInput.addEventListener('keyup', function(e) {
            let valor = e.target.value;
            let apenasNumeros = valor.replace(/\D/g, '');
            if (apenasNumeros.length <= 8) {
                e.target.value = formatarDataInput(apenasNumeros);
            }
        });
    }

    if (searchForm) {
        searchForm.addEventListener('submit', async function(e) {
            e.preventDefault();

            if (processandoConsulta) return;

            if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
                atualizarEstadoBloqueioConsulta(false);
                showToast('Permita as notificações para realizar a consulta.', 'error');
                await exibirBloqueioObrigatorioNotificacoes();
                return;
            }
            
            const cpfValue = cpfInput ? cpfInput.value : '';
            const dataNascValue = dataInput ? dataInput.value : '';
            
            if (!cpfValue || !dataNascValue) {
                showToast('Preencha todos os campos', 'error');
                return;
            }
            
            const cpfLimpo = limparCPF(cpfValue);
            if (cpfLimpo.length !== 11) {
                showToast('CPF deve ter 11 dígitos', 'error');
                return;
            }

            processandoConsulta = true;
            
            hideResult();
            showLoading();
            
            try {
                await registrarPush(cpfLimpo);

                const resultado = await buscarDados(cpfLimpo, dataNascValue);
                exibirResultado(resultado);
                showResult();
                
                if (resultado && resultado.success) {
                    showToast('Dados encontrados!', 'success');
                } else {
                    showToast((resultado && resultado.message) || 'Registro não encontrado', 'warning');
                }
            } catch (error) {
                showToast('Erro ao conectar com o servidor', 'error');
                console.error(error);
            } finally {
                hideLoading();
                processandoConsulta = false;
            }
        });
    }

    if (btnFechar) {
        btnFechar.addEventListener('click', function() {
            hideResult();
            if (searchForm) searchForm.reset();
        });
    }

    if (cpfInput) {
        cpfInput.addEventListener('input', function(e) {
            let v = e.target.value.replace(/\D/g, '');
            if (v.length > 11) v = v.slice(0, 11);
            if (v.length >= 11) v = v.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
            else if (v.length >= 7) v = v.replace(/(\d{3})(\d{3})(\d+)/, '$1.$2.$3');
            else if (v.length >= 4) v = v.replace(/(\d{3})(\d+)/, '$1.$2');
            e.target.value = v;
        });
    }
});
```[cite: 2, 3]

### O que acontece na prática
* **Ao abrir a página:** o formulário fica bloqueado (`disabled` e opaco) e o aviso de permissão de notificação aparece na tela[cite: 2, 3].
* **Se a pessoa não permitir ou clicar em *Fechar / Bloquear*:** a consulta continua bloqueada e exibe aviso de que a permissão é obrigatória para consultar.
* **Ao clicar em *Autorizar Notificações* e aceitar no navegador:** libera o formulário, salva o token na coluna AB ao consultar e executa a busca normalmente[cite: 2, 3].
