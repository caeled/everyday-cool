"""
Local HTTPS Server for Meta Quest 3 WebXR (Tesla Chamber VR)
------------------------------------------------------------
WebXR (VR & Mixed Reality Passthrough) requires HTTPS when opened over Wi-Fi on Quest 3.
Run:  python serve-vr-quest3.py
Then open the printed https://<LAN-IP>:8443/magnetic-chamber-vr.html URL in the Meta Quest Browser
(click Advanced -> Proceed to accept the local self-signed dev certificate).
"""
import datetime
import http.server
import ipaddress
import os
import socket
import ssl
import tempfile
from pathlib import Path

PORT = 8443
BASE_DIR = Path(__file__).resolve().parent
CERT_DIR = BASE_DIR / ".vr_certs"
CERT_FILE = CERT_DIR / "quest3_dev_cert.pem"
KEY_FILE = CERT_DIR / "quest3_dev_key.pem"


def get_lan_ip() -> str:
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


def ensure_cert(lan_ip: str) -> tuple[Path, Path]:
    global CERT_DIR, CERT_FILE, KEY_FILE
    try:
        CERT_DIR.mkdir(exist_ok=True)
    except OSError:
        CERT_DIR = Path(tempfile.gettempdir()) / "tesla_chamber_vr_certs"
        CERT_DIR.mkdir(exist_ok=True)
        CERT_FILE = CERT_DIR / "quest3_dev_cert.pem"
        KEY_FILE = CERT_DIR / "quest3_dev_key.pem"

    if CERT_FILE.exists() and KEY_FILE.exists():
        return CERT_FILE, KEY_FILE
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    from cryptography.x509.oid import NameOID

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    subject = issuer = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "TeslaChamberVR-Local")])
    san_entries = [
        x509.DNSName("localhost"),
        x509.IPAddress(ipaddress.ip_address("127.0.0.1")),
    ]
    try:
        san_entries.append(x509.IPAddress(ipaddress.ip_address(lan_ip)))
    except ValueError:
        pass

    now = datetime.datetime.now(datetime.timezone.utc)
    cert = (
        x509.CertificateBuilder()
        .subject_name(subject)
        .issuer_name(issuer)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - datetime.timedelta(days=1))
        .not_valid_after(now + datetime.timedelta(days=365))
        .add_extension(x509.SubjectAlternativeName(san_entries), critical=False)
        .sign(key, hashes.SHA256())
    )

    KEY_FILE.write_bytes(
        key.private_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PrivateFormat.TraditionalOpenSSL,
            encryption_algorithm=serialization.NoEncryption(),
        )
    )
    CERT_FILE.write_bytes(cert.public_bytes(serialization.Encoding.PEM))
    print(f"Generated self-signed dev TLS certificate in {CERT_DIR}")
    return CERT_FILE, KEY_FILE


def main() -> None:
    os.chdir(BASE_DIR)
    lan_ip = get_lan_ip()
    cert_file, key_file = ensure_cert(lan_ip)

    handler = http.server.SimpleHTTPRequestHandler
    httpd = http.server.ThreadingHTTPServer(("0.0.0.0", PORT), handler)
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(certfile=str(cert_file), keyfile=str(key_file))
    httpd.socket = ctx.wrap_socket(httpd.socket, server_side=True)

    print("=" * 70)
    print("  TESLA CHAMBER VR — Local HTTPS Server for Meta Quest 3")
    print("=" * 70)
    print(f"  Desktop URL : https://localhost:{PORT}/magnetic-chamber-vr.html")
    print(f"  Quest 3 URL : https://{lan_ip}:{PORT}/magnetic-chamber-vr.html")
    print("-" * 70)
    print("  On Meta Quest 3 (same Wi-Fi):")
    print("  1. Open Meta Quest Browser and navigate to the Quest 3 URL above.")
    print("  2. Tap 'Advanced' -> 'Proceed' once for the local dev certificate.")
    print("  3. Click 'Enter VR Chamber' or 'Enter Mixed Reality (Passthrough)'.")
    print("  Press Ctrl+C to stop.")
    print("=" * 70)

    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped.")


if __name__ == "__main__":
    main()
