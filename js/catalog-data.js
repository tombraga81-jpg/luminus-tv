/**
 * LuminUs TV — Catálogo Padrão, Parsers M3U, Xtream Codes & EPG
 * Catálogo demonstrativo nativo, parser M3U/M3U8, cliente Xtream Codes API e motor de guia de programação XMLTV (EPGStore).
 */
(function (App) {
  'use strict';

  const $ = App.$;
  const DefaultCatalog = {
    build() {
      const now = Date.now();
      const hour = 3600 * 1000;
      const baseHour = Math.floor(now / hour) * hour - hour; // Começa 1h atrás

      const HERO_ALPINE = './src/assets/images/hero_alpine_cinema_1795901496175.jpg';
      const THUMB_OCEAN = './src/assets/images/thumb_ocean_doc_1795901496371.jpg';
      const THUMB_SCIFI = './src/assets/images/thumb_scifi_horizon_1795901496931.jpg';
      const THUMB_TOKYO = './src/assets/images/thumb_tokyo_neon_1795901497033.jpg';
      const THUMB_SYMPHONY = './src/assets/images/thumb_symphony_hall_1795901497457.jpg';

      const items = [
        // Canais Ao Vivo (HLS + MPEG-DASH reais)
        {
          id: 'ch-luminus-cinema',
          type: 'live',
          number: 101,
          title: 'LuminUs Cinema 4K',
          group: 'Canais Ao Vivo',
          tvgId: 'luminus.cinema.4k',
          tvgName: 'LuminUs Cinema 4K',
          logo: HERO_ALPINE,
          backdrop: HERO_ALPINE,
          isLogo: false,
          resolution: '4K UHD · HLS',
          description: 'Curadoria contínua de longas-metragens aclamados, produções autorais e estreias cinematográficas em ultra definição.',
          url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8'
        },
        {
          id: 'ch-terra-doc',
          type: 'live',
          number: 102,
          title: 'Terra Blue Planet',
          group: 'Canais Ao Vivo',
          tvgId: 'terra.blue.planet',
          tvgName: 'Terra Blue Planet',
          logo: App.makeSvgLogoDataUri('TERRA BLUE', '#38BDF8'),
          backdrop: THUMB_OCEAN,
          isLogo: true,
          resolution: '1080p · HLS',
          description: 'Documentários de história natural, oceanografia e expedições científicas em altíssima qualidade.',
          url: 'https://cph-p2p-msl.akamaized.net/hls/live/2000341/test/master.m3u8'
        },
        {
          id: 'ch-orbital-sci',
          type: 'live',
          number: 103,
          title: 'Orbital Sci-Fi Live',
          group: 'Canais Ao Vivo',
          tvgId: 'orbital.scifi',
          tvgName: 'Orbital Sci-Fi Live',
          logo: App.makeSvgLogoDataUri('ORBITAL', '#A78BFA'),
          backdrop: THUMB_SCIFI,
          isLogo: true,
          resolution: '1080p · HLS',
          description: 'Ficção científica, astrofísica aplicada e maratonas de clássicos espaciais 24 horas.',
          url: 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8'
        },
        {
          id: 'ch-symphony-live',
          type: 'live',
          number: 104,
          title: 'Philharmonic Stage',
          group: 'Canais Ao Vivo',
          tvgId: 'philharmonic.stage',
          tvgName: 'Philharmonic Stage',
          logo: App.makeSvgLogoDataUri('STAGE HD', '#F59E0B'),
          backdrop: THUMB_SYMPHONY,
          isLogo: true,
          resolution: '1080p · DASH',
          description: 'Transmissões ao vivo de concertos sinfônicos, jazz contemporâneo e grandes festivais europeus.',
          url: 'https://dash.akamaized.net/envivio/EnvivioDash3/manifest.mpd'
        },
        {
          id: 'ch-tokyo-culture',
          type: 'live',
          number: 105,
          title: 'Asia Noir & Arts',
          group: 'Canais Ao Vivo',
          tvgId: 'asia.noir',
          tvgName: 'Asia Noir & Arts',
          logo: App.makeSvgLogoDataUri('ASIA NOIR', '#F43F5E'),
          backdrop: THUMB_TOKYO,
          isLogo: true,
          resolution: '1080p · HLS',
          description: 'Cinema asiático contemporâneo, arquitetura urbana e séries investigativas originais.',
          url: 'https://ireplay.tv/test/blender.m3u8'
        },

        // Filmes VOD (HLS, DASH, MP4 públicos reais)
        {
          id: 'vod-tears-of-steel',
          type: 'movie',
          title: 'Tears of Steel',
          group: 'Filmes em Destaque',
          tvgId: '',
          tvgName: 'Tears of Steel',
          logo: THUMB_SCIFI,
          backdrop: THUMB_SCIFI,
          isLogo: false,
          resolution: '4K · HLS',
          rating: '7.8',
          year: '2012',
          description: 'Em uma Amsterdã futurista, um grupo de cientistas e guerreiros tenta reverter um colapso tecnológico causado por robôs antes que a cidade seja destruída.',
          url: 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8'
        },
        {
          id: 'vod-sintel',
          type: 'movie',
          title: 'Sintel — A Jornada',
          group: 'Filmes em Destaque',
          tvgId: '',
          tvgName: 'Sintel',
          logo: HERO_ALPINE,
          backdrop: HERO_ALPINE,
          isLogo: false,
          resolution: '1080p · MP4',
          rating: '8.3',
          year: '2010',
          description: 'Uma jovem guerreira cruza montanhas geladas e terras inóspitas em busca de um dragão perdido que salvou sua vida quando ela mais precisava.',
          url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4'
        },
        {
          id: 'vod-big-buck',
          type: 'movie',
          title: 'Big Buck Bunny',
          group: 'Animação & Família',
          tvgId: '',
          tvgName: 'Big Buck Bunny',
          logo: THUMB_OCEAN,
          backdrop: THUMB_OCEAN,
          isLogo: false,
          resolution: '1080p · DASH',
          rating: '7.5',
          year: '2008',
          description: 'Clássico curta-metragem de animação em alta definição sobre um coelho pacífico que decide dar uma lição inesquecível em três roedores travessos.',
          url: 'https://dash.akamaized.net/akamai/bbb_30fps/bbb_30fps.mpd'
        },
        {
          id: 'vod-elephants-dream',
          type: 'movie',
          title: 'Elephants Dream',
          group: 'Filmes em Destaque',
          tvgId: '',
          tvgName: 'Elephants Dream',
          logo: THUMB_TOKYO,
          backdrop: THUMB_TOKYO,
          isLogo: false,
          resolution: '1080p · MP4',
          rating: '7.2',
          year: '2006',
          description: 'Dois personagens exploram uma máquina surreal e infinita onde a fronteira entre realidade, controle e imaginação se desfaz a cada sala.',
          url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4'
        },

        // Séries & Documentários
        {
          id: 'ser-alpine-chronicles',
          type: 'series',
          title: 'Crônicas Alpinas',
          group: 'Séries Originais',
          tvgId: '',
          tvgName: 'Crônicas Alpinas',
          logo: HERO_ALPINE,
          backdrop: HERO_ALPINE,
          isLogo: false,
          resolution: '4K · MP4',
          rating: '8.7',
          year: '2025',
          description: 'Isolamento, arquitetura extrema e sobrevivência nas altitudes nevadas dos Alpes enquanto uma equipe investiga sinais misteriosos na montanha.',
          url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
          episodes: [
            { season: '1', episodeNum: 1, title: 'Ep. 1 — A Cabana de Vidro', thumb: HERO_ALPINE, url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4' },
            { season: '1', episodeNum: 2, title: 'Ep. 2 — Tempestade na Crista', thumb: THUMB_SCIFI, url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4' },
            { season: '1', episodeNum: 3, title: 'Ep. 3 — O Último Refúgio', thumb: THUMB_OCEAN, url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4' }
          ]
        },
        {
          id: 'ser-abyss-blue',
          type: 'series',
          title: 'Segredos do Abismo',
          group: 'Documentários 4K',
          tvgId: '',
          tvgName: 'Segredos do Abismo',
          logo: THUMB_OCEAN,
          backdrop: THUMB_OCEAN,
          isLogo: false,
          resolution: '1080p · MP4',
          rating: '8.9',
          year: '2024',
          description: 'Série documental explorando rotas migratórias de baleias jubarte e ecossistemas profundos jamais filmados em ultra definição.',
          url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
          episodes: [
            { season: '1', episodeNum: 1, title: 'Ep. 1 — Correntes Profundas', thumb: THUMB_OCEAN, url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4' },
            { season: '1', episodeNum: 2, title: 'Ep. 2 — Gigantes do Pacífico', thumb: HERO_ALPINE, url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4' }
          ]
        },
        {
          id: 'ser-night-kyoto',
          type: 'series',
          title: 'Sombras de Tóquio',
          group: 'Séries Originais',
          tvgId: '',
          tvgName: 'Sombras de Tóquio',
          logo: THUMB_TOKYO,
          backdrop: THUMB_TOKYO,
          isLogo: false,
          resolution: '1080p · HLS',
          rating: '8.4',
          year: '2025',
          description: 'Um detetive veterano desvenda desaparecimentos ligados a galerias subterrâneas e segredos antigos sob a chuva noturna de Tóquio.',
          url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
          episodes: [
            { season: '1', episodeNum: 1, title: 'Ep. 1 — Chuva em Shinjuku', thumb: THUMB_TOKYO, url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8' },
            { season: '1', episodeNum: 2, title: 'Ep. 2 — O Beco das Lanternas', thumb: THUMB_SYMPHONY, url: 'https://ireplay.tv/test/blender.m3u8' }
          ]
        },
        {
          id: 'ser-sound-architecture',
          type: 'series',
          title: 'Arquitetura do Som',
          group: 'Documentários 4K',
          tvgId: '',
          tvgName: 'Arquitetura do Som',
          logo: THUMB_SYMPHONY,
          backdrop: THUMB_SYMPHONY,
          isLogo: false,
          resolution: '1080p · MP4',
          rating: '8.1',
          year: '2023',
          description: 'Bastidores acústicos das salas de concerto mais emblemáticas do mundo, revelando a engenharia invisível por trás de cada sinfonia.',
          url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
          episodes: [
            { season: '1', episodeNum: 1, title: 'Ep. 1 — Madeira & Ressonância', thumb: THUMB_SYMPHONY, url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4' },
            { season: '1', episodeNum: 2, title: 'Ep. 2 — A Grande Filarmônica', thumb: THUMB_SCIFI, url: 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8' }
          ]
        }
      ];

      // Programação EPG dinâmica ancorada ao horário atual do sistema
      const epgTemplates = {
        'luminus.cinema.4k': [
          ['O Horizonte Perdido', 'Drama europeu premiado em fotografia anamórfica sobre memória e recomeço.', 45],
          ['Inverno na Montanha', 'Suspense psicológico ambientado em um observatório isolado nos Alpes.', 90],
          ['Cinema de Autor: Bastidores', 'Entrevistas exclusivas com diretores de fotografia contemporâneos.', 45],
          ['Noite em Viena', 'Romance contemporâneo em plano-sequência pelas ruas históricas.', 90],
          ['Sessão Meia-Noite', 'Seleção especial de clássicos restaurados em 4K.', 120]
        ],
        'terra.blue.planet': [
          ['Correntes do Atlântico', 'A jornada anual das baleias jubarte pelas águas geladas do sul.', 60],
          ['Recifes Luminosos', 'Vida microscópica e bioluminescência nos oceanos tropicais.', 45],
          ['As Marés do Ártico', 'Impactos sazonais na fauna polar e nos glaciares costeiros.', 60],
          ['Expedição Mariana', 'Submersíveis autônomos revelam espécies inéditas a 8.000 metros.', 90],
          ['Vozes do Oceano', 'Acústica submarina e comunicação entre grandes cetáceos.', 75]
        ],
        'orbital.scifi': [
          ['Estação Aurora: Piloto', 'Engenheiros enfrentam uma tempestade solar em órbita baixa.', 50],
          ['Paradoxo de Fermi', 'Especial científico sobre exoplanetas habitáveis e telescópios espaciais.', 60],
          ['Tears of Steel (Especial)', 'Exibição comentada do curta cyberpunk em alta definição.', 40],
          ['Colônia Kepler-186f', 'Série dramática sobre os primeiros colonizadores de outro sistema.', 90],
          ['Fronteira Estelar', 'Documentário sobre propulsão iônica e futuras missões tripuladas.', 80]
        ],
        'philharmonic.stage': [
          ['Sinfonia Nº 9 — Ao Vivo', 'Orquestra Filarmônica executa obra monumental sob regência convidada.', 75],
          ['Jazz no Auditório', 'Quarteto acústico apresenta repertório autoral minimalista.', 60],
          ['Cello & Piano Recital', 'Sonatas românticas gravadas em sala de madeira acústica.', 45],
          ['Gala de Ópera', 'Arias clássicas com solistas internacionais.', 90],
          ['Sessão Noturna: Ambient', 'Música eletroacústica contemporânea para instrumentos de corda.', 60]
        ],
        'asia.noir': [
          ['Chuva em Shinjuku', 'Episódio inaugural do thriller policial nas vielas iluminadas.', 55],
          ['Mestres da Fotografia', 'O uso da luz neon e sombras no cinema asiático moderno.', 45],
          ['O Último Trem de Osaka', 'Drama intimista sobre encontros casuais durante uma madrugada.', 80],
          ['Arquitetura Viva', 'Residências minimalistas de madeira e concreto no Japão rural.', 50],
          ['Clássico Restaurado', 'Obra seminal do cinema independente dos anos 90.', 100]
        ]
      };

      const programmesByChannel = new Map();
      Object.keys(epgTemplates).forEach((channelId) => {
        let cursor = baseHour;
        const list = [];
        epgTemplates[channelId].forEach(([title, desc, mins]) => {
          const start = cursor;
          const stop = cursor + mins * 60 * 1000;
          list.push({ channelId, title, desc, start, stop });
          cursor = stop;
        });
        programmesByChannel.set(channelId, list);
      });

      return { items, programmesByChannel };
    }
  };

  const M3UParser = {
    RE_TVG_ID: /tvg-id=["']([^"']*)["']/i,
    RE_TVG_NAME: /tvg-name=["']([^"']*)["']/i,
    RE_TVG_LOGO: /tvg-logo=["']([^"']*)["']/i,
    RE_GROUP_TITLE: /group-title=["']([^"']*)["']/i,
    RE_TVG_CHNO: /tvg-chno=["']([^"']*)["']/i,

    parse(text) {
      const lines = text.split(/\r?\n/);
      let epgUrlFromHeader = '';
      const items = [];
      let currentMeta = null;
      let pendingGroup = '';
      let autoIndex = 1;

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        if (line.startsWith('#EXTM3U')) {
          const urlTvgMatch = line.match(/(?:url-tvg|x-tvg-url|tvg-url)=["']([^"']+)["']/i);
          if (urlTvgMatch) {
            epgUrlFromHeader = urlTvgMatch[1].split(',')[0].trim();
          }
          continue;
        }

        if (line.startsWith('#EXTGRP:')) {
          pendingGroup = line.slice(8).trim();
          continue;
        }

        if (line.startsWith('#EXTINF:')) {
          const commaIdx = line.lastIndexOf(',');
          const attrPart = commaIdx >= 0 ? line.slice(8, commaIdx) : line.slice(8);
          const title = commaIdx >= 0 ? line.slice(commaIdx + 1).trim() : `Canal ${autoIndex}`;

          const mId = attrPart.match(this.RE_TVG_ID);
          const mName = attrPart.match(this.RE_TVG_NAME);
          const mLogo = attrPart.match(this.RE_TVG_LOGO);
          const mGroup = attrPart.match(this.RE_GROUP_TITLE);
          const mChno = attrPart.match(this.RE_TVG_CHNO);

          const tvgId = mId ? mId[1].trim() : '';
          const tvgName = (mName ? mName[1].trim() : '') || title;
          const tvgLogo = mLogo ? mLogo[1].trim() : '';
          const rawGroup = (mGroup ? mGroup[1].trim() : '') || pendingGroup || 'Geral';
          const groupTitle = App.sanitizeCategoryName(rawGroup);
          const chno = parseInt(mChno ? mChno[1].trim() : '', 10);

          currentMeta = {
            tvgId,
            tvgName,
            tvgLogo,
            groupTitle,
            title: title || tvgName || `Stream ${autoIndex}`,
            number: Number.isFinite(chno) ? chno : autoIndex
          };
          continue;
        }

        if (line.startsWith('#')) {
          continue;
        }

        // Linha com a URL do stream
        if (/^(https?|rtmp|rtsp|udp|mms|file):\/\//i.test(line) || line.endsWith('.m3u8') || line.endsWith('.mp4') || currentMeta) {
          const meta = currentMeta || {
            tvgId: '',
            tvgName: `Canal ${autoIndex}`,
            tvgLogo: '',
            groupTitle: pendingGroup || 'Geral',
            title: `Canal ${autoIndex}`,
            number: autoIndex
          };

          const type = this.inferType(meta.groupTitle, line, meta.title);
          const hasLogo = Boolean(meta.tvgLogo);

          items.push({
            id: `m3u-${autoIndex}-${App.normalizeKey(meta.title).slice(0, 12)}`,
            type,
            number: type === 'live' ? meta.number : undefined,
            title: meta.title,
            group: meta.groupTitle || (type === 'live' ? 'TV Ao Vivo' : type === 'movie' ? 'Filmes' : 'Séries'),
            tvgId: meta.tvgId,
            tvgName: meta.tvgName,
            logo: meta.tvgLogo,
            backdrop: meta.tvgLogo,
            isLogo: type === 'live' && hasLogo,
            resolution: line.includes('.mpd') ? 'DASH' : line.includes('.m3u8') ? 'HLS' : 'Stream',
            description: `${meta.groupTitle} · Transmissão importada via lista M3U.`,
            url: line
          });

          autoIndex++;
          currentMeta = null;
        }
      }

      return { items, epgUrl: epgUrlFromHeader };
    },

    inferType(group, url, title) {
      const g = App.normalizeKey(group);
      const u = url.toLowerCase();
      const t = App.normalizeKey(title);

      if (/serie|series|novela|temporada|episodio/.test(g) || /s\d{1,2}e\d{1,2}/i.test(title) || u.includes('/series/')) {
        return 'series';
      }
      if (/filme|movie|vod|cinema|lancamento|4k/.test(g) || /\.(mp4|mkv|avi|mov)(\?|$)/i.test(u) || u.includes('/movie/')) {
        return 'movie';
      }
      if (/tv|canal|aoivo|live|esporte|noticia|infantil|aberta/.test(g) || t.includes('hd') || t.includes('fhd')) {
        return 'live';
      }
      return 'live';
    }
  };

  const XtreamClient = {
    normalizeBaseUrl(host) {
      let clean = String(host || '').trim().replace(/\/+$/, '');
      if (!/^https?:\/\//i.test(clean)) {
        clean = 'http://' + clean;
      }
      return clean;
    },

    async fetchJson(url) {
      const resp = await App.smartFetch(url);
      if (!resp.ok) {
        let detail = `HTTP ${resp.status}`;
        try {
          const errJson = await resp.json();
          if (errJson && errJson.error) detail = errJson.error;
        } catch (e) {}
        const err = new Error(detail);
        err.status = resp.status;
        throw err;
      }
      const rawText = (await resp.text()).replace(/^\uFEFF/, '').trim();
      try {
        return JSON.parse(rawText);
      } catch (e) {
        // Alguns painéis PHP imprimem avisos antes do JSON
        const objIdx = rawText.indexOf('{');
        const arrIdx = rawText.indexOf('[');
        const startIdx = [objIdx, arrIdx].filter((i) => i >= 0).sort((a, b) => a - b)[0];
        if (startIdx !== undefined) {
          try {
            return JSON.parse(rawText.slice(startIdx));
          } catch (innerErr) {}
        }
        throw new Error('Resposta inválida do servidor Xtream (não é JSON).');
      }
    },

    async loadCatalog({ host, username, password }) {
      let base = this.normalizeBaseUrl(host);
      let authUrl = `${base}/player_api.php?username=${encodeURIComponent(username)}&password=${encodeURIComponent(password)}`;

      // Dispara autenticação + catálogos em paralelo para economizar 1 ciclo completo de rede na inicialização
      const initialFetch = (bUrl) => Promise.all([
        this.fetchJson(bUrl).catch((err) => ({ _authError: err })),
        this.fetchJson(`${bUrl}&action=get_live_categories`).catch(() => []),
        this.fetchJson(`${bUrl}&action=get_live_streams`).catch(() => []),
        this.fetchJson(`${bUrl}&action=get_vod_categories`).catch(() => []),
        this.fetchJson(`${bUrl}&action=get_vod_streams`).catch(() => []),
        this.fetchJson(`${bUrl}&action=get_series_categories`).catch(() => []),
        this.fetchJson(`${bUrl}&action=get_series`).catch(() => [])
      ]);

      let [authInfo, liveCats, liveStreams, vodCats, vodStreams, seriesCats, seriesList] = await initialFetch(authUrl);

      if (!authInfo || authInfo._authError) {
        const firstErr = (authInfo && authInfo._authError) || new Error('Falha ao conectar ao servidor Xtream.');
        authInfo = null;

        // Tenta HTTPS automaticamente caso HTTP sem porta específica retorne erro
        if (/^http:\/\/[^/:]+$/i.test(base)) {
          const httpsBase = base.replace(/^http:\/\//i, 'https://');
          const httpsAuthUrl = `${httpsBase}/player_api.php?username=${encodeURIComponent(username)}&password=${encodeURIComponent(password)}`;
          try {
            const httpsRes = await initialFetch(httpsAuthUrl);
            if (httpsRes[0] && !httpsRes[0]._authError) {
              authInfo = httpsRes[0];
              liveCats = httpsRes[1];
              liveStreams = httpsRes[2];
              vodCats = httpsRes[3];
              vodStreams = httpsRes[4];
              seriesCats = httpsRes[5];
              seriesList = httpsRes[6];
              base = httpsBase;
              authUrl = httpsAuthUrl;
            }
          } catch (httpsErr) {}
        }

        // Fallback final para endpoint M3U padrão (get.php) caso player_api.php esteja desabilitado
        if (!authInfo) {
          const m3uFallbackUrl = `${base}/get.php?username=${encodeURIComponent(username)}&password=${encodeURIComponent(password)}&type=m3u_plus&output=m3u8`;
          try {
            const m3uResp = await App.smartFetch(m3uFallbackUrl);
            if (m3uResp.ok) {
              const m3uText = await m3uResp.text();
              const parsed = M3UParser.parse(m3uText);
              if (parsed.items.length) {
                return {
                  items: parsed.items,
                  xmltvUrl: `${base}/xmltv.php?username=${encodeURIComponent(username)}&password=${encodeURIComponent(password)}`
                };
              }
            }
          } catch (m3uErr) {}
          throw firstErr;
        }
      }

      if (!authInfo || (authInfo.user_info && authInfo.user_info.auth === 0)) {
        throw new Error('Credenciais Xtream inválidas.');
      }

      const mapCats = (arr) => {
        const m = new Map();
        if (Array.isArray(arr)) {
          arr.forEach((c) => m.set(String(c.category_id), App.sanitizeCategoryName(c.category_name)));
        }
        return m;
      };

      const liveCatMap = mapCats(liveCats);
      const vodCatMap = mapCats(vodCats);
      const seriesCatMap = mapCats(seriesCats);

      const items = [];

      if (Array.isArray(liveStreams)) {
        liveStreams.forEach((ch, idx) => {
          const group = liveCatMap.get(String(ch.category_id)) || 'Ao Vivo';
          items.push({
            id: `xt-live-${ch.stream_id}`,
            type: 'live',
            number: ch.num || idx + 1,
            streamId: ch.stream_id,
            title: ch.name || `Canal ${idx + 1}`,
            group,
            tvgId: ch.epg_channel_id || '',
            tvgName: ch.name || '',
            logo: ch.stream_icon || '',
            backdrop: ch.stream_icon || '',
            isLogo: Boolean(ch.stream_icon),
            resolution: 'Ao Vivo · HLS',
            description: `${group} · Canal transmitido via Xtream Codes.`,
            url: `${base}/live/${encodeURIComponent(username)}/${encodeURIComponent(password)}/${ch.stream_id}.m3u8`
          });
        });
      }

      if (Array.isArray(vodStreams)) {
        vodStreams.forEach((vod) => {
          const group = vodCatMap.get(String(vod.category_id)) || 'Filmes';
          const ext = vod.container_extension || 'mp4';
          const plotText = String(vod.plot || vod.description || '').trim();
          const imdb = App.formatImdbRating(vod.rating, vod.rating_5based);
          const yearRaw = vod.year || vod.releasedate || '';
          const yearMatch = String(yearRaw).match(/(19|20)\d{2}/);
          items.push({
            id: `xt-vod-${vod.stream_id}`,
            type: 'movie',
            streamId: vod.stream_id,
            title: vod.name || 'Filme',
            group,
            tvgId: '',
            tvgName: vod.name || '',
            logo: vod.stream_icon || '',
            backdrop: vod.stream_icon || '',
            isLogo: false,
            resolution: ext.toUpperCase(),
            containerExt: ext,
            rating: imdb,
            year: yearMatch ? yearMatch[0] : '',
            genre: vod.genre || '',
            hasPlot: Boolean(plotText),
            description: plotText || `${group} · Filme sob demanda.`,
            url: vod.direct_source || `${base}/movie/${encodeURIComponent(username)}/${encodeURIComponent(password)}/${vod.stream_id}.${ext}`
          });
        });
      }

      if (Array.isArray(seriesList)) {
        seriesList.forEach((ser) => {
          const group = seriesCatMap.get(String(ser.category_id)) || 'Séries';
          const cover = ser.cover || (Array.isArray(ser.backdrop_path) ? ser.backdrop_path[0] : '') || '';
          const plotText = String(ser.plot || ser.description || '').trim();
          const imdb = App.formatImdbRating(ser.rating, ser.rating_5based);
          const yearRaw = ser.releaseDate || ser.year || '';
          const yearMatch = String(yearRaw).match(/(19|20)\d{2}/);
          items.push({
            id: `xt-series-${ser.series_id}`,
            type: 'series',
            seriesId: ser.series_id,
            title: ser.name || 'Série',
            group,
            tvgId: '',
            tvgName: ser.name || '',
            logo: cover,
            backdrop: cover,
            isLogo: false,
            resolution: 'Série VOD',
            rating: imdb,
            year: yearMatch ? yearMatch[0] : '',
            genre: ser.genre || '',
            hasPlot: Boolean(plotText),
            description: plotText || `${group} · Selecione em Detalhes para escolher o episódio.`,
            url: '' // Carregado via get_series_info sob demanda
          });
        });
      }

      const xmltvUrl = `${base}/xmltv.php?username=${encodeURIComponent(username)}&password=${encodeURIComponent(password)}`;
      return { items, xmltvUrl, resolvedHost: base };
    },

    vodInfoCache: new Map(),
    seriesInfoCache: new Map(),

    async fetchVodInfo(config, vodId) {
      let base = this.normalizeBaseUrl(config.host);
      const cacheKey = `${base}|${vodId}`;
      if (this.vodInfoCache.has(cacheKey)) {
        return this.vodInfoCache.get(cacheKey);
      }

      const buildInfoUrl = (b) =>
        `${b}/player_api.php?username=${encodeURIComponent(config.username)}&password=${encodeURIComponent(config.password)}&action=get_vod_info&vod_id=${encodeURIComponent(vodId)}`;

      let data = null;
      try {
        data = await this.fetchJson(buildInfoUrl(base));
      } catch (err) {
        if (/^http:\/\/[^/:]+$/i.test(base)) {
          const httpsBase = base.replace(/^http:\/\//i, 'https://');
          data = await this.fetchJson(buildInfoUrl(httpsBase));
          base = httpsBase;
        } else {
          throw err;
        }
      }

      const info = (data && data.info && typeof data.info === 'object') ? data.info : {};
      const movieData = (data && data.movie_data && typeof data.movie_data === 'object') ? data.movie_data : {};
      const plot = String(info.plot || info.description || info.overview || '').trim();
      const rating = App.formatImdbRating(info.rating || movieData.rating, info.rating_5based || movieData.rating_5based);
      const yearRaw = info.releasedate || info.release_date || info.year || '';
      const yearMatch = String(yearRaw).match(/(19|20)\d{2}/);
      const backdrop = (Array.isArray(info.backdrop_path) && info.backdrop_path[0]) || info.movie_image || info.cover_big || '';

      const result = {
        plot,
        rating,
        year: yearMatch ? yearMatch[0] : '',
        genre: info.genre || '',
        duration: info.duration || '',
        backdrop
      };
      this.vodInfoCache.set(cacheKey, result);
      return result;
    },

    async fetchSeriesEpisodes(config, seriesId) {
      let base = this.normalizeBaseUrl(config.host);
      const cacheKey = `${base}|${seriesId}`;
      if (this.seriesInfoCache.has(cacheKey)) {
        return this.seriesInfoCache.get(cacheKey);
      }

      const buildInfoUrl = (b) =>
        `${b}/player_api.php?username=${encodeURIComponent(config.username)}&password=${encodeURIComponent(config.password)}&action=get_series_info&series_id=${encodeURIComponent(seriesId)}`;

      let data = null;
      try {
        data = await this.fetchJson(buildInfoUrl(base));
      } catch (err) {
        if (/^http:\/\/[^/:]+$/i.test(base)) {
          const httpsBase = base.replace(/^http:\/\//i, 'https://');
          data = await this.fetchJson(buildInfoUrl(httpsBase));
          base = httpsBase;
        } else {
          throw err;
        }
      }

      const info = (data && data.info && typeof data.info === 'object') ? data.info : {};
      const seriesInfoCover = info.cover || (Array.isArray(info.backdrop_path) ? info.backdrop_path[0] : '') || '';

      const episodes = [];
      const pushEpisode = (ep, fallbackSeason, fallbackNum) => {
        if (!ep || typeof ep !== 'object') return;
        const epId = ep.id || ep.stream_id;
        if (!epId && !ep.direct_source) return;
        const ext = ep.container_extension || 'mp4';
        const season = String(ep.season || fallbackSeason || '1');
        const episodeNum = Number(ep.episode_num || ep.episode || fallbackNum || episodes.length + 1);
        const epUrl = ep.direct_source || `${base}/series/${encodeURIComponent(config.username)}/${encodeURIComponent(config.password)}/${epId}.${ext}`;
        const epThumb = (ep.info && (ep.info.movie_image || ep.info.cover_big || ep.info.cover))
          || ep.movie_image
          || ep.cover
          || seriesInfoCover
          || '';

        episodes.push({
          id: epId ? String(epId) : '',
          season,
          episodeNum,
          title: ep.title || `Temporada ${season} · Episódio ${episodeNum}`,
          thumb: epThumb,
          url: epUrl
        });
      };

      if (data && data.episodes) {
        if (Array.isArray(data.episodes)) {
          data.episodes.forEach((ep, idx) => pushEpisode(ep, ep.season || '1', idx + 1));
        } else if (typeof data.episodes === 'object') {
          Object.keys(data.episodes).forEach((seasonKey) => {
            const seasonBucket = data.episodes[seasonKey];
            if (Array.isArray(seasonBucket)) {
              seasonBucket.forEach((ep, idx) => pushEpisode(ep, seasonKey, idx + 1));
            } else if (seasonBucket && typeof seasonBucket === 'object') {
              Object.keys(seasonBucket).forEach((epKey, idx) => {
                pushEpisode(seasonBucket[epKey], seasonKey, Number(epKey) || idx + 1);
              });
            }
          });
        }
      }

      episodes.sort((a, b) => {
        const sDiff = (Number(a.season) || 0) - (Number(b.season) || 0);
        if (sDiff !== 0) return sDiff;
        return (Number(a.episodeNum) || 0) - (Number(b.episodeNum) || 0);
      });

      const plot = String(info.plot || info.description || '').trim();
      const rating = App.formatImdbRating(info.rating, info.rating_5based);
      const yearRaw = info.releaseDate || info.year || '';
      const yearMatch = String(yearRaw).match(/(19|20)\d{2}/);
      const result = {
        episodes,
        plot,
        rating,
        year: yearMatch ? yearMatch[0] : '',
        genre: info.genre || '',
        backdrop: (Array.isArray(info.backdrop_path) && info.backdrop_path[0]) || seriesInfoCover
      };
      this.seriesInfoCache.set(cacheKey, result);
      return result;
    },

    async fetchShortEpg(config, streamId) {
      const base = this.normalizeBaseUrl(config.host);
      const url = `${base}/player_api.php?username=${encodeURIComponent(config.username)}&password=${encodeURIComponent(config.password)}&action=get_short_epg&stream_id=${encodeURIComponent(streamId)}&limit=4`;
      const data = await this.fetchJson(url);
      if (!data || !Array.isArray(data.epg_listings)) return [];
      return data.epg_listings.map((entry) => ({
        title: this.safeBase64Decode(entry.title),
        desc: this.safeBase64Decode(entry.description),
        start: Number(entry.start_timestamp) * 1000 || Date.parse(entry.start),
        stop: Number(entry.stop_timestamp) * 1000 || Date.parse(entry.end)
      }));
    },

    safeBase64Decode(str) {
      if (!str) return '';
      try {
        return decodeURIComponent(escape(atob(str)));
      } catch (e) {
        return str;
      }
    }
  };

  const EPGStore = {
    channelsById: new Map(),      // id -> { id, displayNames: [], icon }
    channelNameIndex: new Map(),  // normalizedName -> channelId
    programmesByChannel: new Map(), // channelId -> [{ title, desc, start, stop }]

    clear() {
      this.channelsById.clear();
      this.channelNameIndex.clear();
      this.programmesByChannel.clear();
    },

    loadPrebuilt(programmesByChannel, append = false) {
      if (!append) this.clear();
      programmesByChannel.forEach((list, channelId) => {
        const existing = this.programmesByChannel.get(channelId) || [];
        const merged = existing.concat(list);
        merged.sort((a, b) => a.start - b.start);
        this.programmesByChannel.set(channelId, merged);
        this.channelNameIndex.set(App.normalizeKey(channelId), channelId);
      });
    },

    parseXmltvDate(str) {
      // Formato XMLTV padrão: YYYYMMDDHHmmss +ZZZZ
      const m = String(str || '').trim().match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})\s*([+-]\d{4})?/);
      if (!m) return NaN;
      const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`;
      if (m[7]) {
        const tz = `${m[7].slice(0, 3)}:${m[7].slice(3, 5)}`;
        return Date.parse(iso + tz);
      }
      return Date.parse(iso + 'Z');
    },

    async fetchAndParse(url, append = false) {
      if (!url) return 0;
      const resp = await App.smartFetch(url);
      if (!resp.ok) throw new Error(`Falha ao baixar EPG (${resp.status})`);

      let xmlText = '';
      if (url.toLowerCase().endsWith('.gz') && typeof DecompressionStream !== 'undefined' && resp.body) {
        const decompressedStream = resp.body.pipeThrough(new DecompressionStream('gzip'));
        xmlText = await new Response(decompressedStream).text();
      } else {
        xmlText = await resp.text();
      }

      return this.parseXmlString(xmlText, append);
    },

    parseXmlString(xml, append = false) {
      if (!append) this.clear();
      if (!xml) return 0;

      // Parse leve baseado em regex para baixo uso de RAM em XMLTVs grandes na Smart TV
      const channelRe = /<channel\s+id=["']([^"']+)["'][^>]*>([\s\S]*?)<\/channel>/gi;
      let chMatch;
      while ((chMatch = channelRe.exec(xml)) !== null) {
        const id = App.decodeXmlEntities(chMatch[1]);
        const body = chMatch[2];
        const names = [];
        const nameRe = /<display-name[^>]*>([\s\S]*?)<\/display-name>/gi;
        let nm;
        while ((nm = nameRe.exec(body)) !== null) {
          const clean = App.decodeXmlEntities(nm[1].trim());
          if (clean) {
            names.push(clean);
            if (!this.channelNameIndex.has(App.normalizeKey(clean))) {
              this.channelNameIndex.set(App.normalizeKey(clean), id);
            }
          }
        }
        if (!this.channelNameIndex.has(App.normalizeKey(id))) {
          this.channelNameIndex.set(App.normalizeKey(id), id);
        }
        if (!this.channelsById.has(id)) {
          this.channelsById.set(id, { id, displayNames: names });
        }
      }

      const progRe = /<programme\s+([^>]+)>([\s\S]*?)<\/programme>/gi;
      let pMatch;
      let count = 0;
      const seenKeys = new Set();

      if (append) {
        this.programmesByChannel.forEach((arr, chId) => {
          arr.forEach((p) => seenKeys.add(`${chId}|${p.start}|${p.stop}`));
        });
      }

      while ((pMatch = progRe.exec(xml)) !== null) {
        const attrs = pMatch[1];
        const body = pMatch[2];

        const startStr = (attrs.match(/start=["']([^"']+)["']/i) || [])[1];
        const stopStr = (attrs.match(/stop=["']([^"']+)["']/i) || [])[1];
        const channelId = App.decodeXmlEntities((attrs.match(/channel=["']([^"']+)["']/i) || [])[1] || '');

        if (!channelId || !startStr || !stopStr) continue;
        const start = this.parseXmltvDate(startStr);
        const stop = this.parseXmltvDate(stopStr);
        if (!Number.isFinite(start) || !Number.isFinite(stop)) continue;

        const dedupKey = `${channelId}|${start}|${stop}`;
        if (append && seenKeys.has(dedupKey)) continue;
        if (append) seenKeys.add(dedupKey);

        const titleMatch = body.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
        const descMatch = body.match(/<desc[^>]*>([\s\S]*?)<\/desc>/i);
        const subMatch = body.match(/<sub-title[^>]*>([\s\S]*?)<\/sub-title>/i);

        const title = titleMatch ? App.decodeXmlEntities(titleMatch[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim()) : 'Sem título';
        const descRaw = descMatch ? descMatch[1] : subMatch ? subMatch[1] : '';
        const desc = App.decodeXmlEntities(descRaw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim());

        if (!this.programmesByChannel.has(channelId)) {
          this.programmesByChannel.set(channelId, []);
        }
        this.programmesByChannel.get(channelId).push({ channelId, title, desc, start, stop });
        count++;
      }

      this.programmesByChannel.forEach((arr) => arr.sort((a, b) => a.start - b.start));
      return count;
    },

    resolveChannelId(item) {
      if (!item) return null;
      if (item.tvgId && this.programmesByChannel.has(item.tvgId)) {
        return item.tvgId;
      }
      const normId = App.normalizeKey(item.tvgId);
      if (normId && this.channelNameIndex.has(normId)) {
        return this.channelNameIndex.get(normId);
      }
      const normName = App.normalizeKey(item.tvgName || item.title);
      if (normName && this.channelNameIndex.has(normName)) {
        return this.channelNameIndex.get(normName);
      }
      // Correspondência parcial aproximada pelo nome do canal
      for (const [key, mappedId] of this.channelNameIndex.entries()) {
        if (normName && (key.includes(normName) || normName.includes(key))) {
          return mappedId;
        }
      }
      return null;
    },

    getProgrammes(item) {
      const resolvedId = this.resolveChannelId(item);
      if (!resolvedId) return [];
      return this.programmesByChannel.get(resolvedId) || [];
    },

    getNowAndNext(item, nowMs = Date.now()) {
      const list = this.getProgrammes(item);
      if (!list.length) return { now: null, next: null, progress: 0 };

      let nowProg = null;
      let nextProg = null;

      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        if (nowMs >= p.start && nowMs < p.stop) {
          nowProg = p;
          nextProg = list[i + 1] || null;
          break;
        }
        if (p.start > nowMs && !nextProg) {
          nextProg = p;
          break;
        }
      }

      let progress = 0;
      if (nowProg) {
        const total = Math.max(1, nowProg.stop - nowProg.start);
        progress = Math.min(100, Math.max(0, Math.round(((nowMs - nowProg.start) / total) * 100)));
      }

      return { now: nowProg, next: nextProg, progress };
    }
  };

  Object.assign(App, {
    DefaultCatalog, M3UParser, XtreamClient, EPGStore
  });
})(window.LuminUs = window.LuminUs || {});
