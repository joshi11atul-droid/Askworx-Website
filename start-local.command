#!/bin/sh
cd "$(dirname "$0")"
(sleep 1; open http://localhost:8000/ 2>/dev/null || xdg-open http://localhost:8000/ 2>/dev/null) &
echo "Public: http://localhost:8000/   Admin: http://localhost:8000/admin/"
echo "Keep this window open. Press Ctrl+C to stop."
python3 -m http.server 8000
