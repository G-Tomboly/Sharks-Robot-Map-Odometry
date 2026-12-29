# 🦈 Sharks Odometry

> Ferramenta web para times de robótica FLL mapear obstáculos no campo visualmente e exportar coordenadas reais para algoritmos de navegação autônoma.

<p align="center">
  <img src="team-photo.jpeg" alt="Sharks FLL" width="600" />
</p>

<p align="center">
  <b>Sharks FLL Team — Taubaté, SP 🇧🇷</b><br/>
  <i>FIRST LEGO League — Unearthed Season</i>
</p>

---

## ✨ O que faz

- 📷 Upload de imagem do campo (PNG/JPG) ou carregamento automático do Tapete FLL Unearthed
- 🔲 Grade configurável (linhas × colunas) com sliders
- 🖱️ Clique para marcar obstáculo, arraste para pintar várias células
- 🟠 Overlay laranja nos obstáculos com feedback de hover
- 📐 Coordenadas em mm em tempo real na toolbar
- 🐍 Export `.py` com `OBSTACULOS = [{"x": (x1,x2), "y": (y1,y2)}, ...]`
- 📄 Export `.json` para outros sistemas
- 📋 Copiar para clipboard com um clique
- 🗑️ Limpar todos os obstáculos

---

## 🗂️ Estrutura

```
sharks-odometry/
├── index.html        # Interface completa
├── style.css         # Tema dark (roxo + laranja)
├── script.js         # Lógica modular + imagens em base64
├── team-photo.jpeg   # Foto do time (para README)
└── README.md
```

> **Nota:** O tapete FLL e a logo dos Sharks estão embedados em base64 dentro do `script.js`. Não é necessário nenhum arquivo de imagem externo para o app funcionar.

---

## ⚙️ Arquitetura JS

| Módulo | Responsabilidade |
|---|---|
| `AppState` | Estado global — `grid[][]`, config, imagem |
| `CanvasRenderer` | Canvas API: imagem → overlays → grade → hover |
| `GridController` | Mouse/touch, drag-to-paint, toggle células |
| `CoordEngine` | `(row, col)` → `{x:[x1,x2], y:[y1,y2]}` em mm |
| `ExportManager` | Python/JSON, download, clipboard |
| `UIController` | DOM, sliders, stats, upload, toast |

---

## 📐 Sistema de Coordenadas

```
x_start = col  * escala_mm
x_end   = (col + 1) * escala_mm
y_start = row  * escala_mm
y_end   = (row + 1) * escala_mm
```

**Escala padrão:** `50 mm/célula`

---

## 🐍 Exemplo de Output Python

```python
# Sharks Odometry
# Grade: 20x20 | Escala: 50mm/cel | Obstaculos: 3

OBSTACULOS = [
    {"x": (100, 150), "y": (50, 100)},
    {"x": (150, 200), "y": (50, 100)},
    {"x": (200, 250), "y": (100, 150)},
]
```

Antes de integrar ao código Python, confirme a escala real, a origem dos eixos e o sentido de Y utilizado pelo sistema de navegação. Os limites exportados representam regiões da grade, não a geometria exata do obstáculo; valide a margem de segurança no robô físico.

---

## 🚀 Rodando Localmente

**VS Code (recomendado):**
1. Instala a extensão **Live Server** (Ritwick Dey)
2. Clica com botão direito em `index.html` → **Open with Live Server**
3. Abre em `http://127.0.0.1:5500`

**Python:**
```bash
python -m http.server 8080
# Abre http://localhost:8080
```

---

## ☁️ Deploy (Vercel)

```bash
git clone https://github.com/G-Tomboly/Sharks-Robot-Map-Odometry.git
cd Sharks-Robot-Map-Odometry
python -m http.server 8080
```

Para hospedar uma cópia: importe o repositório na [Vercel](https://vercel.com) e publique como site estático. A versão existente está disponível em [Sharks Robot Map Odometry](https://sharks-robot-map-odometry.vercel.app/).

**Framework:** `Other` | **Build command:** vazio | **Output dir:** vazio

---

## 🛠️ Tech Stack

`HTML5` · `CSS3` · `Canvas API` · `Vanilla JS ES6+` · `Web Clipboard API`

---

<p align="center">Made with 🧡 by <b>Sharks FLL</b></p>
