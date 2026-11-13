export function HomePage({ signedIn }: { signedIn: boolean }) {
  return <main className="home">
    <section className="hero">
      <p className="eyebrow">Minecraft Java Edition</p>
      <h1>Твоят свят.<br /><em>Твоите правила.</em></h1>
      <p className="intro">Играй с приятели в локалната мрежа на собствен Minecraft сървър с 2 GB RAM.</p>
      <a className="button" href="#plan">Виж безплатния план ↓</a>
    </section>
    <section id="plan" className="card plan" aria-labelledby="plan-title">
      <p className="eyebrow">Хостинг план</p>
      <h2 id="plan-title">Minecraft · 2 GB</h2>
      <p className="price">Безплатно</p>
      <ul>
        <li>2 GB RAM</li>
        <li>Minecraft Java Edition</li>
        <li>Директна връзка по IP и порт</li>
      </ul>
      <a className="button" href={signedIn ? '/account' : '/register'}>{signedIn ? 'Моят акаунт' : 'Създай акаунт'}</a>
    </section>
  </main>;
}
