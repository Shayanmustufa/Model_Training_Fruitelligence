import { useState } from "react";
import QRCode from "qrcode";

export function printQr(image: string, title: string) {
  const label = window.open("", "_blank", "popup");
  if (!label) return;
  label.opener = null;
  label.document.title = title;
  const heading = label.document.createElement("h1");
  heading.textContent = title;
  const qr = label.document.createElement("img");
  qr.alt = title;
  qr.width = 232;
  qr.height = 232;
  qr.onload = () => { label.focus(); label.print(); };
  label.document.body.append(heading, qr);
  qr.src = image;
}

export default function ConsignmentLabel({ id, token }: { id: string; token?: string }) {
  const [label, setLabel] = useState<{ url: string; image: string }>();
  const [error, setError] = useState(false);
  async function generate() {
    setError(false);
    const url = new URL(token ? `/trace/consignment/${token}` : "/operations-preview", location.origin);
    if (!token) url.searchParams.set("consignment", id);
    try { setLabel({ url: url.href, image: await QRCode.toDataURL(url.href, { width: 232, margin: 2 }) }); }
    catch { setError(true); }
  }
  return <div>
    {label ? <figure><a href={label.url}><img src={label.image} alt={`Consignment ${id} QR label`} width={160} height={160} /></a>
      <figcaption><a href={label.url}>Open consignment trace</a> · <a href={label.image} download={`${id}-consignment.png`}>Download consignment label</a> <button type="button" onClick={() => printQr(label.image, id)}>Print QR</button></figcaption>
    </figure> : <button type="button" onClick={() => void generate()}>Generate consignment QR</button>}
    {error && <p role="alert">The consignment label could not be generated.</p>}
  </div>;
}
