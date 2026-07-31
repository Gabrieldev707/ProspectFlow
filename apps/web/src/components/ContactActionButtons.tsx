import { ExternalLink, Instagram, Mail, Map, MessageCircle, Phone } from "lucide-react";
import {
  externalHref,
  mailtoHref,
  resolveWhatsappTarget,
  telHref,
  whatsappHref,
  type CompanyDTO
} from "@prospectflow/shared";

interface ContactActionButtonsProps {
  company: CompanyDTO;
}

export function ContactActionButtons({ company }: ContactActionButtonsProps) {
  // Celular sem WhatsApp confirmado ainda vale o botão — é assim que os leads da
  // Receita ficam acionáveis. O título avisa que a origem é inferida.
  const whatsapp = resolveWhatsappTarget(company);
  const whatsappUrl = whatsapp ? whatsappHref(whatsapp.number) : null;
  const phoneUrl = telHref(company.phone);
  const emailUrl = mailtoHref(company.email);
  const instagramUrl = externalHref(company.instagramUrl);
  const mapsUrl = externalHref(company.googleMapsUrl);
  const websiteUrl = externalHref(company.websiteUrl);

  return (
    <div className="contact-action-buttons" aria-label="Ações de contato">
      {whatsappUrl ? (
        <a
          className="btn btn-sm"
          href={whatsappUrl}
          target="_blank"
          rel="noreferrer"
          title={whatsapp?.confirmed ? "WhatsApp confirmado" : "Celular — WhatsApp não confirmado"}
        >
          <MessageCircle size={14} /> WhatsApp{whatsapp?.confirmed ? "" : " ?"}
        </a>
      ) : null}
      {phoneUrl ? <a className="btn btn-sm" href={phoneUrl}><Phone size={14} /> Ligar</a> : null}
      {emailUrl ? <a className="btn btn-sm" href={emailUrl}><Mail size={14} /> Email</a> : null}
      {instagramUrl ? <a className="btn btn-sm" href={instagramUrl} target="_blank" rel="noreferrer"><Instagram size={14} /> Instagram</a> : null}
      {mapsUrl ? <a className="btn btn-sm" href={mapsUrl} target="_blank" rel="noreferrer"><Map size={14} /> Maps</a> : null}
      {websiteUrl ? <a className="btn btn-sm" href={websiteUrl} target="_blank" rel="noreferrer"><ExternalLink size={14} /> Site</a> : null}
    </div>
  );
}
