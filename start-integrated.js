#!/usr/bin/env node

/**
 * Complete Integration Startup Script
 * Ensures frontend and backend are properly connected
 */

const { spawn } = require('child_process');
const { existsSync } = require('fs');
const path = require('path');

console.log('🚀 Starting Sui Poker with Full Integration...\n');

// Check if we're in the right directory
if (!existsSync('package.json')) {
  console.error('❌ Please run this script from the project root directory');
  process.exit(1);
}

// Check if backend dependencies are installed
const backendPackageJson = path.join('backend', 'package.json');
if (!existsSync(path.join('backend', 'node_modules'))) {
  console.log('📦 Installing backend dependencies...');
  const install = spawn('npm', ['install'], { 
    cwd: 'backend', 
    stdio: 'inherit',
    shell: true
  });
  
  install.on('close', (code) => {
    if (code === 0) {
      console.log('✅ Backend dependencies installed');
      startServices();
    } else {
      console.error('❌ Failed to install backend dependencies');
      process.exit(1);
    }
  });
} else {
  startServices();
}

function startServices() {
  console.log('\n🎮 Starting Sui Poker Services...');
  console.log('🔗 Frontend: http://localhost:3000');
  console.log('🔗 Backend: http://localhost:3001');
  console.log('🔧 Debug Panel: Click "🔧 Debug" in the bottom-right corner\n');
  
  // Start the development servers
  const dev = spawn('npm', ['run', 'dev'], { 
    stdio: 'inherit',
    shell: true
  });
  
  dev.on('close', (code) => {
    console.log(`\n👋 Services stopped with code ${code}`);
  });

  // Handle graceful shutdown
  process.on('SIGINT', () => {
    console.log('\n🛑 Shutting down services...');
    dev.kill('SIGINT');
    process.exit(0);
  });
}

console.log('💡 Integration Features:');
console.log('   ✅ Real-time Socket.IO communication');
console.log('   ✅ Sui blockchain integration');
console.log('   ✅ Auto-recovery mechanisms');
console.log('   ✅ Debug panel for monitoring');
console.log('   ✅ CORS and environment configured');
console.log('');
