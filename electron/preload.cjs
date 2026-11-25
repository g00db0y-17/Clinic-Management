const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('clinicOSDesktop', {
  isDesktop: true,
  platform: process.platform,
});
