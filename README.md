WebAuthn Fingerprint Login — Demo

This repository provides a minimal full-stack demo that uses the WebAuthn API (platform authenticator like Windows Hello / Touch ID) to register and authenticate users using a biometric (fingerprint/face) on the device.

Files added:
- `index.html` — Frontend UI and client-side WebAuthn flows (register/login).
- `server.js` — Express server that implements WebAuthn endpoints using `@simplewebauthn/server` and a simple `users.json` store.
- `users.json` — Simple file-backed store for users and credentials.
- `package.json` — Manifest with dependencies and start scripts.

Quick setup
1. Install dependencies:

```powershell
cd f:/code/verification
npm install
```

2. Start the server:

```powershell
npm start
```

3. Open the demo in your browser:

- Navigate to http://localhost:3000
- Use the Register pane to register a username (e.g. `alice`). The browser will prompt for your platform authenticator (Windows Hello / Touch ID).
- After successful registration, use the Login pane with the same username to sign in using the authenticator.

Deployment Instructions
------------------------

1. Prerequisites:
   - Node.js 16 or higher
   - A domain name with SSL/TLS certificate
   - A web server (e.g., Nginx) for SSL termination

2. Choose your deployment platform:

   A. Deploy to Heroku:
   ```bash
   # Install Heroku CLI and login
   heroku login
   
   # Create new app
   heroku create your-app-name
   
   # Set environment variables
   heroku config:set NODE_ENV=production
   heroku config:set DOMAIN=your-domain.com
   
   # Deploy
   git push heroku main
   ```

   B. Deploy to DigitalOcean App Platform:
   - Fork this repository to your GitHub account
   - In DigitalOcean, create a new App
   - Connect to your GitHub repository
   - Set environment variables in the App settings
   - Deploy

   C. Deploy to your own server:
   ```bash
   # On your server
   git clone your-repository-url
   cd your-project
   
   # Copy and edit production environment file
   cp .env.production .env
   nano .env  # Edit with your settings
   
   # Install dependencies and start
   npm install --production
   npm start
   ```

3. Configure Nginx (if using your own server):
   ```nginx
   server {
       listen 443 ssl http2;
       server_name your-domain.com;

       # SSL configuration
       ssl_certificate /path/to/cert.pem;
       ssl_certificate_key /path/to/key.pem;

       location / {
           proxy_pass http://localhost:3000;
           proxy_set_header Host $host;
           proxy_set_header X-Real-IP $remote_addr;
       }
   }
   ```

Important Production Requirements
-------------------------------
1. HTTPS is REQUIRED for WebAuthn in production
   - WebAuthn only works in secure contexts
   - Get a free SSL certificate from Let's Encrypt

2. Domain Configuration
   - Update DOMAIN in .env to match your actual domain
   - The rpID must be your domain without protocol/port

3. Security Considerations
   - The current user storage uses a JSON file
   - For production, implement a proper database
   - Add rate limiting for registration/login
   - Implement proper session management
   - Add CSRF protection
   - Monitor for suspicious activities

4. Monitoring and Maintenance
   - Set up error logging (e.g., Sentry)
   - Monitor server health
   - Keep dependencies updated
   - Regularly backup user data

Next Steps / Improvements
------------------------
1. Security Enhancements:
   - Add sessions and JWT tokens
   - Implement a real database
   - Add rate limiting
   - Add CSRF protection

2. Features:
   - User management dashboard
   - Multiple authenticator support
   - Credential recovery flow
   - Activity logging
