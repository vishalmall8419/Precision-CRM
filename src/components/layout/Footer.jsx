export default function Footer() {
  return (
    <footer className="footer d-block d-md-flex justify-content-between text-md-start text-center">
      <p className="mb-md-0 mb-1">Copyright © {new Date().getFullYear()}<a className="ms-1 link-primary text-decoration-underline" href="#">CRMS</a></p>
      <div className="d-flex align-items-center gap-2 footer-links justify-content-center justify-content-md-end"><a href="#">About</a><a href="#">Terms</a><a href="#">Contact Us</a></div>
    </footer>
  );
}
