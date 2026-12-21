# Stone, Paper, Scissors Arcade

A web-based **Stone, Paper, Scissors** game built with Python (Flask), HTML, CSS, and JavaScript. It supports both **Vs CPU** matches (with selectable difficulty levels and high-streak tracking) and local 2-player **Vs Friend** duels with persistent sessions.

## Features

- **Game Modes**
  - **Best of 3** (First to 2 wins)
  - **Best of 5** (First to 3 wins)
  - **Endless Mode** (No match limit)
- **Play Options**
  - **Vs CPU** with `easy`, `normal`, and `hard` difficulty levels
  - **Vs Friend** for local 2-player duels
- **Session Persistence** – Tracks match history and streaks using secure Flask sessions (`HttpOnly`, `SameSite=Lax`)
- **Responsive UI** – Clean frontend served via Flask templates and static assets (`style.css` and `script.js`)

## Tech Stack

- **Backend:** Python, Flask, python-dotenv
- **Frontend:** HTML5, CSS3, Vanilla JavaScript

## Project Structure

```text
STONE-PAPER-SCISSOR/
├── app.py
├── .gitignore
├── static/
│   ├── style.css
│   └── script.js
└── templates/
    └── index.html
```

## Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/maheshyadav938099-wq/STONE-PAPER-SCISSOR.git
cd STONE-PAPER-SCISSOR
```

### 2. Create and activate a virtual environment

**Windows (PowerShell):**

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

**macOS / Linux:**

```bash
python3 -m venv .venv
source .venv/bin/activate
```

### 3. Install dependencies

```bash
python -m pip install flask python-dotenv
```

### 4. Configure environment variables

Create a `.env` file in the root directory (next to `app.py`) and add a secret key:

```env
SECRET_KEY=your-secret-key-here
```

### 5. Run the application

```bash
python app.py
```

Open your browser and go to:

```text
http://127.0.0.1:5000
```

## License

This project is open source and available for personal and educational use.