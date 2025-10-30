/**
 * Simple icon generator script for PWA
 *
 * This creates basic placeholder icons. Replace with proper icons later.
 *
 * Usage: node scripts/generate-icons.js
 *
 * Note: This creates simple SVG-based icons. For production, use proper PNG icons
 * created with design tools or the guidelines in public/PWA_SETUP.md
 */

const fs = require('fs');
const path = require('path');

const publicDir = path.join(__dirname, '../public');

// SVG template for the icon
const createSVGIcon = (size) => `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
  <!-- Background -->
  <rect width="${size}" height="${size}" fill="#0a0a0a" rx="${size * 0.1}"/>

  <!-- Musical note icon -->
  <g transform="translate(${size * 0.3}, ${size * 0.2})">
    <!-- Note stem -->
    <rect x="${size * 0.15}" y="0" width="${size * 0.06}" height="${size * 0.5}" fill="#ffffff" rx="${size * 0.02}"/>

    <!-- Note head -->
    <ellipse cx="${size * 0.1}" cy="${size * 0.5}" rx="${size * 0.1}" ry="${size * 0.075}" fill="#ffffff"/>

    <!-- Speed lines -->
    <line x1="${size * -0.05}" y1="${size * 0.15}" x2="${size * 0.05}" y2="${size * 0.15}"
          stroke="#ffffff" stroke-width="${size * 0.02}" stroke-linecap="round" opacity="0.7"/>
    <line x1="${size * -0.05}" y1="${size * 0.25}" x2="${size * 0.08}" y2="${size * 0.25}"
          stroke="#ffffff" stroke-width="${size * 0.02}" stroke-linecap="round" opacity="0.7"/>
    <line x1="${size * -0.05}" y1="${size * 0.35}" x2="${size * 0.05}" y2="${size * 0.35}"
          stroke="#ffffff" stroke-width="${size * 0.02}" stroke-linecap="round" opacity="0.7"/>
  </g>

  <!-- Text label -->
  <text x="${size * 0.5}" y="${size * 0.85}"
        font-family="Arial, sans-serif"
        font-size="${size * 0.12}"
        font-weight="bold"
        fill="#ffffff"
        text-anchor="middle">TEMPO FLOW</text>
</svg>`;

// Create SVG files
const sizes = [192, 512];

sizes.forEach(size => {
  const filename = `icon-${size}x${size}.svg`;
  const filepath = path.join(publicDir, filename);
  const svgContent = createSVGIcon(size);

  fs.writeFileSync(filepath, svgContent, 'utf8');
  console.log(`Created ${filename}`);
});

console.log('\nSVG icons created successfully!');
console.log('\nIMPORTANT: These are placeholder SVG icons.');
console.log('For production, create proper PNG icons following the guidelines in:');
console.log('  public/PWA_SETUP.md');
console.log('\nTo use PNG icons, either:');
console.log('  1. Design icons in a graphics editor (Figma, Photoshop, etc.)');
console.log('  2. Use an online PWA icon generator');
console.log('  3. Convert SVG to PNG using ImageMagick or similar tools');
