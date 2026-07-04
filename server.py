#!/usr/bin/env python3
"""
Simple HTTP Server for Healthcare Platform GUI
Runs on port 8000 and serves the frontend application
"""

import http.server
import socketserver
import os
import webbrowser
from pathlib import Path

# Configuration
PORT = 8000
HANDLER = http.server.SimpleHTTPRequestHandler

class GUIHandler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        # Serve index.html for root path
        if self.path == '/' or self.path == '':
            self.path = '/index.html'
        
        # Add CORS headers
        self.send_response(200)
        self.send_header('Content-type', self._guess_type(self.path))
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, Authorization')
        self.end_headers()
        
        return super().do_GET()
    
    def log_message(self, format, *args):
        # Custom logging
        print(f"[{self.log_date_time_string()}] {format % args}")

def start_server():
    # Change to GUI directory
    gui_dir = Path(__file__).parent.absolute()
    os.chdir(gui_dir)
    
    print("\n" + "="*60)
    print("🏥 Healthcare Platform GUI Server")
    print("="*60)
    print(f"\n📍 Server running on: http://localhost:{PORT}")
    print(f"📂 Serving files from: {gui_dir}")
    print("\n✨ Features:")
    print("   • Doctor Discovery & Search")
    print("   • Appointment Booking")
    print("   • Appointment Management")
    print("   • Patient Reviews & Ratings")
    print("   • User Profile Management")
    print("\n💡 Quick Start:")
    print("   1. Open http://localhost:{PORT} in your browser")
    print("   2. Register or Login")
    print("   3. Browse and book appointments with doctors")
    print("\n⚠️  Note: Backend API should be running on port 3000")
    print("   Run: npm run dev (in project root)")
    print("\n" + "="*60 + "\n")
    
    with socketserver.TCPServer(("", PORT), GUIHandler) as httpd:
        try:
            # Open browser automatically
            webbrowser.open(f'http://localhost:{PORT}')
            print(f"✅ Opening browser at http://localhost:{PORT}...\n")
            print("Press Ctrl+C to stop the server\n")
            
            # Serve forever
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\n\n🛑 Server stopped by user")
            print("="*60 + "\n")
            return

if __name__ == '__main__':
    start_server()
