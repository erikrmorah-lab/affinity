const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');

const session = require('express-session');
const bcrypt = require('bcrypt');

// ========== CONFIGURACIÓN DE BASES DE DATOS ==========
const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('./database.db');

// Crear tabla de respuestas si no existe
db.run(`CREATE TABLE IF NOT EXISTS responses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    p1 TEXT,
    p2 TEXT,
    p3 TEXT,
    p4 TEXT,
    p5 TEXT,
    p6 TEXT,
    p7 TEXT,
    p8 TEXT
)`);

const app = express();
const PORT = process.env.PORT || 3000;

// ========== MIDDLEWARE ==========
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(__dirname));

// ✅ IMPORTANTE: Servir la carpeta uploads estáticamente
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// ========== CONFIGURACIÓN DE MULTER PARA SUBIR ARCHIVOS ==========
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        let folder = 'uploads/';
        if (file.fieldname === 'video' || file.fieldname === 'videoCover') {
            folder = 'uploads/videos/';
        } else if (file.fieldname === 'pdf' || file.fieldname === 'pdfCover') {
            folder = 'uploads/pdf/';
        }
        
        // Crear carpeta si no existe
        if (!fs.existsSync(folder)) {
            fs.mkdirSync(folder, { recursive: true });
        }
        cb(null, folder);
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({ storage: storage });

// Asegurar que existen los directorios
const uploadDir = path.join(__dirname, 'uploads');
const videosDir = path.join(__dirname, 'uploads/videos');
const pdfDir = path.join(__dirname, 'uploads/pdf');

if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
if (!fs.existsSync(videosDir)) fs.mkdirSync(videosDir, { recursive: true });
if (!fs.existsSync(pdfDir)) fs.mkdirSync(pdfDir, { recursive: true });

console.log('📁 Directorios creados:');
console.log('   - uploads/', fs.existsSync(uploadDir) ? '✅' : '❌');
console.log('   - uploads/videos/', fs.existsSync(videosDir) ? '✅' : '❌');
console.log('   - uploads/pdf/', fs.existsSync(pdfDir) ? '✅' : '❌');

// ========== CONFIGURACIÓN DE ARCHIVOS MULTIMEDIA ==========
const configPath = path.join(__dirname, 'media-config.json');

// Inicializar configuración si no existe
if (!fs.existsSync(configPath)) {
    fs.writeFileSync(configPath, JSON.stringify({
        hasVideo: false,
        videoUrl: null,
        hasVideoCover: false,
        videoCoverUrl: null,
        hasPdf: false,
        pdfUrl: null,
        hasPdfCover: false,
        pdfCoverUrl: null
    }, null, 2));
}

function getMediaConfig() {
    return JSON.parse(fs.readFileSync(configPath, 'utf8'));
}

function saveMediaConfig(config) {
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
}

// ========== SESSION ==========
app.use(session({
    secret: 'clave_super_segura_v2',
    resave: false,
    saveUninitialized: false,
    cookie: {
        secure: false,
        httpOnly: true,
        maxAge: 3600000
    }
}));

// ========== AUTENTICACIÓN ADMIN ==========
const ADMIN_USER = 'admin';
const ADMIN_PASS = 'Affinity2026!';

app.post('/api/admin/login', (req, res) => {
    const { username, password } = req.body;
    if (username === ADMIN_USER && password === ADMIN_PASS) {
        const token = Buffer.from(`${username}:${Date.now()}`).toString('base64');
        req.session.adminToken = token;
        res.json({ success: true, token: token });
    } else {
        res.status(401).json({ error: 'Credenciales incorrectas' });
    }
});

function verificarAdmin(req, res, next) {
    if (req.session.adminToken) {
        next();
    } else {
        res.status(401).json({ error: 'No autorizado' });
    }
}

// ========== ENDPOINTS PARA FORMULARIO ==========
app.post('/api/submit', (req, res) => {
    const { p1, p2, p3, p4, p5, p6, p7, p8 } = req.body;
    
    if (!p1 || !p2) {
        return res.status(400).json({ error: 'Faltan campos requeridos' });
    }
    
    db.run(`INSERT INTO responses (p1, p2, p3, p4, p5, p6, p7, p8) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [p1, p2, p3 || '', p4 || '', p5 || '', p6 || '', p7 || '', p8 || ''],
        function(err) {
            if (err) {
                console.error('Error al guardar:', err);
                return res.status(500).json({ error: 'Error al guardar respuesta' });
            }
            res.json({ success: true, message: 'Formulario enviado correctamente' });
        });
});

// ========== ENDPOINTS ADMIN ==========
app.get('/api/admin/responses', verificarAdmin, (req, res) => {
    db.all(`SELECT id, timestamp, p1, p2, p3, p4, p5, p6, p7, p8 FROM responses ORDER BY timestamp DESC`, [], (err, rows) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        const responses = rows.map(row => ({
            id: row.id,
            timestamp: row.timestamp,
            data: {
                p1: row.p1,
                p2: row.p2,
                p3: row.p3,
                p4: row.p4,
                p5: row.p5,
                p6: row.p6,
                p7: row.p7,
                p8: row.p8
            }
        }));
        res.json({ responses });
    });
});

app.delete('/api/admin/responses', verificarAdmin, (req, res) => {
    const { id, deleteAll } = req.body;
    
    if (deleteAll) {
        db.run(`DELETE FROM responses`, (err) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ success: true, message: 'Todas las respuestas eliminadas' });
        });
    } else if (id) {
        db.run(`DELETE FROM responses WHERE id = ?`, [id], (err) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ success: true, message: 'Respuesta eliminada' });
        });
    } else {
        res.status(400).json({ error: 'Se requiere id o deleteAll' });
    }
});

// ========== ENDPOINTS PARA MULTIMEDIA ==========
app.get('/api/config', (req, res) => {
    const config = getMediaConfig();
    // Asegurar que las URLs sean accesibles
    res.json(config);
});

app.post('/api/admin/upload/video', verificarAdmin, upload.single('video'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'No se recibió ningún video' });
    }
    const videoUrl = '/uploads/videos/' + req.file.filename;
    const config = getMediaConfig();
    config.hasVideo = true;
    config.videoUrl = videoUrl;
    saveMediaConfig(config);
    console.log('✅ Video subido:', videoUrl);
    res.json({ success: true, videoUrl });
});

app.post('/api/admin/upload/video-cover', verificarAdmin, upload.single('videoCover'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'No se recibió ninguna imagen' });
    }
    const videoCoverUrl = '/uploads/videos/' + req.file.filename;
    const config = getMediaConfig();
    config.hasVideoCover = true;
    config.videoCoverUrl = videoCoverUrl;
    saveMediaConfig(config);
    console.log('✅ Portada de video subida:', videoCoverUrl);
    res.json({ success: true, videoCoverUrl });
});

app.post('/api/admin/upload/pdf', verificarAdmin, upload.single('pdf'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'No se recibió ningún PDF' });
    }
    const pdfUrl = '/uploads/pdf/' + req.file.filename;
    const config = getMediaConfig();
    config.hasPdf = true;
    config.pdfUrl = pdfUrl;
    saveMediaConfig(config);
    console.log('✅ PDF subido:', pdfUrl);
    res.json({ success: true, pdfUrl });
});

app.post('/api/admin/upload/pdf-cover', verificarAdmin, upload.single('pdfCover'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'No se recibió ninguna imagen' });
    }
    const pdfCoverUrl = '/uploads/pdf/' + req.file.filename;
    const config = getMediaConfig();
    config.hasPdfCover = true;
    config.pdfCoverUrl = pdfCoverUrl;
    saveMediaConfig(config);
    console.log('✅ Portada de PDF subida:', pdfCoverUrl);
    res.json({ success: true, pdfCoverUrl });
});

app.delete('/api/admin/delete/video', verificarAdmin, (req, res) => {
    const config = getMediaConfig();
    if (config.videoUrl) {
        const filePath = path.join(__dirname, config.videoUrl);
        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
            console.log('🗑️ Video eliminado:', filePath);
        }
    }
    config.hasVideo = false;
    config.videoUrl = null;
    saveMediaConfig(config);
    res.json({ success: true });
});

app.delete('/api/admin/delete/video-cover', verificarAdmin, (req, res) => {
    const config = getMediaConfig();
    if (config.videoCoverUrl) {
        const filePath = path.join(__dirname, config.videoCoverUrl);
        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
            console.log('🗑️ Portada de video eliminada:', filePath);
        }
    }
    config.hasVideoCover = false;
    config.videoCoverUrl = null;
    saveMediaConfig(config);
    res.json({ success: true });
});

app.delete('/api/admin/delete/pdf', verificarAdmin, (req, res) => {
    const config = getMediaConfig();
    if (config.pdfUrl) {
        const filePath = path.join(__dirname, config.pdfUrl);
        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
            console.log('🗑️ PDF eliminado:', filePath);
        }
    }
    config.hasPdf = false;
    config.pdfUrl = null;
    saveMediaConfig(config);
    res.json({ success: true });
});

app.delete('/api/admin/delete/pdf-cover', verificarAdmin, (req, res) => {
    const config = getMediaConfig();
    if (config.pdfCoverUrl) {
        const filePath = path.join(__dirname, config.pdfCoverUrl);
        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
            console.log('🗑️ Portada de PDF eliminada:', filePath);
        }
    }
    config.hasPdfCover = false;
    config.pdfCoverUrl = null;
    saveMediaConfig(config);
    res.json({ success: true });
});

// ========== INICIAR SERVIDOR ==========
app.listen(PORT, () => {
    console.log(`
    ═══════════════════════════════════════════════════════
    🚀 SERVIDOR ACTIVO
    🔗 http://localhost:${PORT}/index.html
    👤 Admin: admin
    🔑 Pass: Affinity2026!
    
    📁 Uploads: ./uploads/
    📹 Videos: ./uploads/videos/
    📄 PDFs: ./uploads/pdf/
    
    ✅ Verificar que las rutas estáticas funcionan:
    - http://localhost:${PORT}/uploads/
    ═══════════════════════════════════════════════════════
    `);
});