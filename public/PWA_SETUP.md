# PWA Icon Setup Instructions

## Required Icons

To complete the PWA setup, you need to create two icon files:

1. **icon-192x192.png** - 192x192 pixels
2. **icon-512x512.png** - 512x512 pixels

Place these files in the `/public` directory.

## Creating Icons

### Option 1: Using Design Tools

Use any image editor (Photoshop, GIMP, Figma, etc.) to create:

- **192x192 PNG**: Smaller icon for app drawer/home screen
- **512x512 PNG**: Larger icon for splash screens and high-resolution displays

### Option 2: Using Online Tools

Several free online tools can help:

- [PWA Asset Generator](https://www.pwabuilder.com/imageGenerator)
- [RealFaviconGenerator](https://realfavicongenerator.net/)
- [Favicon.io](https://favicon.io/)

### Option 3: Convert Existing Logo

If you have an SVG or high-res PNG logo:

```bash
# Using ImageMagick
convert logo.png -resize 192x192 icon-192x192.png
convert logo.png -resize 512x512 icon-512x512.png

# Using Node.js sharp library
npm install sharp-cli -g
sharp -i logo.png -o icon-192x192.png resize 192 192
sharp -i logo.png -o icon-512x512.png resize 512 512
```

## Icon Design Guidelines

### Safe Zone
- Keep important content within the center 80% of the icon
- Outer 10% on each side may be cropped on some devices

### Shape
- Use a square canvas (1:1 aspect ratio)
- Avoid sharp corners (they'll be rounded on some platforms)
- Consider how the icon looks with rounded corners

### Colors
- Use colors that match your app's theme
- Ensure good contrast against both light and dark backgrounds
- Consider using a solid background color

### Content
- Keep it simple and recognizable at small sizes
- Use your app's logo or a distinctive symbol
- Avoid text unless it's part of your logo

## Temporary Placeholders

Until you create proper icons, you can use placeholder images:

### Using Text-to-Image

```bash
# Create simple colored squares with text
convert -size 192x192 xc:#0a0a0a -fill white -pointsize 72 \
  -gravity center -annotate +0+0 'TF' icon-192x192.png

convert -size 512x512 xc:#0a0a0a -fill white -pointsize 196 \
  -gravity center -annotate +0+0 'TF' icon-512x512.png
```

### Using Online Placeholder Services

You can temporarily use placeholder services in development:

```json
// In manifest.json (not recommended for production)
"icons": [
  {
    "src": "https://via.placeholder.com/192x192/0a0a0a/ffffff?text=TF",
    "sizes": "192x192",
    "type": "image/png"
  },
  {
    "src": "https://via.placeholder.com/512x512/0a0a0a/ffffff?text=TF",
    "sizes": "512x512",
    "type": "image/png"
  }
]
```

## Testing Your Icons

After creating icons:

1. Build and deploy your app
2. Open in Chrome DevTools > Application > Manifest
3. Check that icons load correctly
4. Test installation on a mobile device
5. Verify icons appear correctly on home screen

## Additional Icon Sizes (Optional)

For better cross-platform support, consider adding:

- **72x72**: Small icon size
- **96x96**: Small/medium icon size
- **128x128**: Medium icon size
- **144x144**: Medium/large icon size
- **152x152**: iPad size
- **384x384**: Large icon size

Add these to your manifest.json icons array if created.
