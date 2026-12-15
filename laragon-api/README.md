# Connecting Wavelength to Laragon (MySQL + PHP)

1. **Start Laragon** (Apache/Nginx + MySQL).
2. **Create the MySQL Database**:
   - Open Laragon **Database** (HeidiSQL or phpMyAdmin) and run `schema.sql` from this folder to create `wavelength_db`.
3. **Expose the PHP API**:
   - Copy or symlink this `laragon-api/` folder to `C:\laragon\www\wavelength-api\`.
   - Verify it responds in your browser at:
     `http://localhost/wavelength-api/index.php?action=stats`
4. **Connect Wavelength**:
   - When running locally (`localhost`), Wavelength automatically probes `http://localhost/wavelength-api/index.php`.
   - To customize the endpoint, copy `.env.example` to `.env.local` and set:
     ```env
     VITE_LARAGON_API_URL=http://localhost/wavelength-api/index.php
     ```
   - Open **Library → Table** view to see live **Laragon MySQL** connection status and sync tracks directly to MySQL!
