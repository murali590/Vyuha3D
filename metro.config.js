// Metro is the tool that packs your code and files into the app.
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// Allow .glb files (3D models) to be packed into the app.
config.resolver.assetExts.push('glb');

// Make every file use the same copy of three.js. Two copies cause bugs.
const threeFile = path.join(__dirname, 'node_modules/three/build/three.module.js');
config.resolver.resolveRequest = (context, name, platform) =>
  name === 'three'
    ? { type: 'sourceFile', filePath: threeFile }
    : context.resolveRequest(context, name, platform);

module.exports = config;
