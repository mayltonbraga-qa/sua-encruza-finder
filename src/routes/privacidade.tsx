import { createFileRoute } from "@tanstack/react-router";
import { AppShell, ScreenHeader } from "@/components/AppShell";
import { CONTACT_EMAIL } from "@/lib/site";

// Written from what the app actually does today. Still worth a review by someone who knows LGPD.
const UPDATED = "dezembro de 2026";

export const Route = createFileRoute("/privacidade")({
  head: () => ({
    meta: [
      { property: "og:title", content: "Política de privacidade — Sua Encruza" },
      { property: "og:description", content: "Como o Sua Encruza trata sua localização, sua conta e seus dados." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Política de privacidade — Sua Encruza" },
      { name: "description", content: "Como o Sua Encruza trata sua localização, sua conta e seus dados." },
    ],
  }),
  component: PrivacyPage,
});

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="font-display text-lg text-gold">{title}</h2>
      <div className="divider-gold my-2" />
      <div className="text-sm text-muted-foreground leading-relaxed space-y-2">{children}</div>
    </section>
  );
}

function PrivacyPage() {
  return (
    <AppShell>
      <ScreenHeader title="Privacidade" subtitle={`Atualizada em ${UPDATED}`} />
      <div className="px-5 pb-8">
        <Section title="Resumo">
          <p>
            O Sua Encruza usa sua localização só para mostrar o mapa e achar encruzilhadas e pontos de força perto de você.
            Você pode usar o app sem criar conta.
          </p>
        </Section>

        <Section title="Localização">
          <p>
            Com a sua permissão, usamos a posição do aparelho para centralizar o mapa e calcular distâncias. Nosso
            servidor recebe essa posição para fazer a busca, mas <strong>não a guarda</strong>. Guardamos apenas uma
            área aproximada (arredondada em cerca de 275 m) com as encruzilhadas encontradas, por até 90 dias, sem
            ligação com você, para acelerar buscas de outras pessoas na mesma região.
          </p>
          <p>
            A última posição usada (do GPS ou de um endereço buscado) fica salva <strong>apenas no seu aparelho</strong>,
            para abrir o mapa no lugar certo quando o GPS não estiver disponível. Ela não é enviada a nós.
          </p>
          <p>Você pode revogar a permissão nas configurações do aparelho a qualquer momento.</p>
        </Section>

        <Section title="Conta (opcional)">
          <p>
            Se você criar uma conta (e-mail e senha, ou login com Google), guardamos seu e-mail e, quando o Google
            informa, seu nome e foto. Com a conta você pode salvar:
          </p>
          <ul className="list-disc pl-5 space-y-1">
            <li>favoritos;</li>
            <li>histórico das suas buscas de endereço (as 30 mais recentes; você pode apagar no Perfil);</li>
            <li>avaliações e comentários. Os comentários aparecem para os outros usuários sem o seu nome.</li>
          </ul>
        </Section>

        <Section title="Serviços de terceiros">
          <ul className="list-disc pl-5 space-y-1">
            <li>
              <strong>Google (Maps, Street View e geocodificação):</strong> exibe o mapa e o Street View e recebe o
              endereço de IP e dados técnicos do seu aparelho. Os endereços que você digita na busca são enviados ao
              Google pelo nosso servidor para encontrar o local.
            </li>
            <li>
              <strong>OpenStreetMap (Overpass):</strong> fonte dos dados de ruas nas regiões que ainda não têm cópia no
              próprio app. A consulta é feita só pelo nosso servidor a dois serviços públicos, overpass-api.de (FOSSGIS)
              e overpass.private.coffee (Private.coffee). Eles recebem a área aproximada da busca e o raio, sem o seu IP e sem ligação com você.
            </li>
            <li>
              <strong>Supabase e hospedagem:</strong> guardam a conta e os dados acima e podem manter registros
              técnicos de funcionamento.
            </li>
          </ul>
          <p>
            Os pontos de força vêm de uma cópia do OpenStreetMap guardada no próprio app: essa busca não envia sua posição
            exata, só pede o arquivo da região (cerca de 110 km de lado).
          </p>
          <p>
            As encruzilhadas das regiões com mais ruas também vêm de uma cópia do OpenStreetMap guardada no próprio app,
            em arquivos de cerca de 11 km de lado. Nas outras regiões, a busca passa pelo nosso servidor, como descrito acima.
          </p>
          <p>Não vendemos seus dados nem usamos publicidade.</p>
        </Section>

        <Section title="Seus direitos">
          <p>
            Você pode pedir acesso, correção ou exclusão dos seus dados, inclusive da conta inteira. O histórico, as
            avaliações e os favoritos também podem ser apagados dentro do app.
          </p>
          <p>
            Contato:{" "}
            <a href={`mailto:${CONTACT_EMAIL}`} className="underline underline-offset-2 text-foreground">
              {CONTACT_EMAIL}
            </a>
          </p>
        </Section>
      </div>
    </AppShell>
  );
}
