// Cloudflare Workers - Deploy to your-subdomain.workers.dev

const HTML_DASHBOARD = `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Weather Station Dashboard</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            min-height: 100vh;
            padding: 20px;
        }
        .container {
            max-width: 800px;
            margin: 0 auto;
            background: rgba(255,255,255,0.95);
            border-radius: 20px;
            padding: 30px;
            box-shadow: 0 20px 40px rgba(0,0,0,0.1);
        }
        h1 {
            text-align: center;
            color: #333;
            margin-bottom: 30px;
            font-size: 2.5em;
        }
        .stats-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 20px;
            margin-bottom: 30px;
        }
        .stat-card {
            background: linear-gradient(135deg, #74b9ff, #0984e3);
            color: white;
            padding: 25px;
            border-radius: 15px;
            text-align: center;
            transition: transform 0.3s ease;
        }
        .stat-card:hover {
            transform: translateY(-5px);
        }
        .stat-value {
            font-size: 2.5em;
            font-weight: bold;
            margin-bottom: 5px;
        }
        .stat-label {
            font-size: 1.1em;
            opacity: 0.9;
        }
        .history {
            background: #f8f9fa;
            padding: 20px;
            border-radius: 10px;
            margin-top: 20px;
        }
        table {
            width: 100%;
            border-collapse: collapse;
        }
        th, td {
            padding: 12px;
            text-align: left;
            border-bottom: 1px solid #dee2e6;
        }
        th {
            background: #495057;
            color: white;
        }
        .status {
            padding: 10px;
            border-radius: 5px;
            text-align: center;
            font-weight: bold;
        }
        .status.online { background: #d4edda; color: #155724; }
        .status.offline { background: #f8d7da; color: #721c24; }
        @media (max-width: 768px) {
            .stats-grid { grid-template-columns: 1fr 1fr; }
            h1 { font-size: 2em; }
        }
    </style>
</head>
<body>
    <div class="container">
        <h1>🌤️ Weather Station</h1>
        <div id="status" class="status offline">Status: Offline</div>
        
        <div class="stats-grid">
            <div class="stat-card" id="temp-card">
                <div class="stat-value" id="temperature">--°C</div>
                <div class="stat-label">Temperature</div>
            </div>
            <div class="stat-card" id="humidity-card">
                <div class="stat-value" id="humidity">--%</div>
                <div class="stat-label">Humidity</div>
            </div>
            <div class="stat-card" id="light-card">
                <div class="stat-value" id="light">--</div>
                <div class="stat-label">Light Level</div>
            </div>
            <div class="stat-card" id="last-update-card">
                <div class="stat-value" id="last-update">--</div>
                <div class="stat-label">Last Update</div>
            </div>
        </div>
        
        <div class="history">
            <h3>📊 Recent Readings</h3>
            <table id="data-table">
                <thead>
                    <tr>
                        <th>Time</th>
                        <th>Temp (°C)</th>
                        <th>Humidity (%)</th>
                        <th>Light</th>
                    </tr>
                </thead>
                <tbody id="table-body">
                </tbody>
            </table>
        </div>
    </div>

    <script>
        let dataHistory = [];
        
        // Auto-refresh every 10 seconds
        setInterval(fetchData, 10000);
        fetchData(); // Initial load
        
        async function fetchData() {
            try {
                const response = await fetch('/data');
                const data = await response.json();
                
                if (data.current) {
                    updateDashboard(data.current);
                    updateStatus('online');
                    addToHistory(data.current);
                }
            } catch (error) {
                console.error('Error fetching data:', error);
                updateStatus('offline');
            }
        }
        
        function updateDashboard(data) {
            document.getElementById('temperature').textContent = data.temperature + '°C';
            document.getElementById('humidity').textContent = data.humidity + '%';
            document.getElementById('light').textContent = data.light;
            document.getElementById('last-update').textContent = new Date(data.timestamp).toLocaleTimeString();
        }
        
        function updateStatus(status) {
            const statusEl = document.getElementById('status');
            statusEl.textContent = 'Status: ' + (status === 'online' ? 'Online' : 'Offline');
            statusEl.className = 'status ' + status;
        }
        
        function addToHistory(data) {
            dataHistory.unshift({
                timestamp: new Date(data.timestamp).toLocaleString(),
                temperature: data.temperature,
                humidity: data.humidity,
                light: data.light
            });
            
            // Keep only last 10 readings
            if (dataHistory.length > 10) {
                dataHistory = dataHistory.slice(0, 10);
            }
            
            updateTable();
        }
        
        function updateTable() {
            const tbody = document.getElementById('table-body');
            tbody.innerHTML = '';
            
            dataHistory.forEach(row => {
                const tr = document.createElement('tr');
                tr.innerHTML = \`
                    <td>\${row.timestamp}</td>
                    <td>\${row.temperature}°C</td>
                    <td>\${row.humidity}%</td>
                    <td>\${row.light}</td>
                \`;
                tbody.appendChild(tr);
            });
        }
    </script>
</body>
</html>
`;

addEventListener('fetch', event => {
  event.respondWith(handleRequest(event.request));
});

async function handleRequest(request) {
  const url = new URL(request.url);
  
  // Handle data POST from ESP8266
  if (request.method === 'POST' && url.pathname === '/data') {
    try {
      const data = await request.json();
      
      // Store data in KV (Cloudflare Workers KV)
      await WEATHER_DATA.put('current', JSON.stringify({
        temperature: data.temperature,
        humidity: data.humidity,
        light: data.light,
        timestamp: Date.now(),
        device: data.device
      }));
      
      // Also store history (last 100 readings)
      const history = await WEATHER_DATA.get('history', { type: 'json' }) || [];
      history.unshift({
        temperature: data.temperature,
        humidity: data.humidity,
        light: data.light,
        timestamp: Date.now()
      });
      if (history.length > 100) {
        history.length = 100;
      }
      await WEATHER_DATA.put('history', JSON.stringify(history));
      
      return new Response(JSON.stringify({ 
        status: 'success', 
        message: 'Data received' 
      }), {
        headers: { 'Content-Type': 'application/json' }
      });
    } catch (error) {
      return new Response(JSON.stringify({ 
        status: 'error', 
        message: 'Invalid JSON' 
      }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }
  }
  
  // Handle GET requests for dashboard and data
  if (url.pathname === '/data' || url.pathname === '/') {
    try {
      const current = await WEATHER_DATA.get('current', { type: 'json' });
      
      if (url.pathname === '/data') {
        // API endpoint for AJAX requests
        return new Response(JSON.stringify({
          current: current || null
        }), {
          headers: { 'Content-Type': 'application/json' }
        });
      }
      
      // Main dashboard page
      return new Response(HTML_DASHBOARD, {
        headers: { 'Content-Type': 'text/html' }
      });
    } catch (error) {
      return new Response(HTML_DASHBOARD, {
        headers: { 'Content-Type': 'text/html' }
      });
    }
  }
  
  return new Response('Not Found', { status: 404 });
}