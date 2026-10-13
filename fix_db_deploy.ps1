$env:Path = "C:\Users\gonro\AppData\Local\Programs\Git\cmd;" + $env:Path

git add .
git commit -m "fix: Agregar psycopg2 a requirements raiz y forzar dialecto en database.py"
git push origin main
