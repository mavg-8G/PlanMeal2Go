<script lang="ts">
  let { name, size = 20 }: { name: keyof typeof paths; size?: number } = $props();
  const paths = {
    home: 'm3 10 9-7 9 7M5 9v12h14V9M9 21v-8h6v8',
    calendar: 'M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2m3 10h2m4 0h2m-8 4h2',
    shopping: 'm3 3 2 2 3 12h11l3-10H6m3 14h.01M18 21h.01',
    pantry: 'M4 3h16v18H4zM4 10h16M8 6v1m0 7v3',
    menu: 'M4 6h16M4 12h16M4 18h16',
    arrow: 'M4 12h16m-6-6 6 6-6 6',
    chevron: 'm9 5 7 7-7 7',
    down: 'm6 9 6 6 6-6',
    plus: 'M12 5v14M5 12h14',
    users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.87M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8m7-7.87a4 4 0 0 1 0 7.75',
    sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42',
    moon: 'M21 12.8A9 9 0 0 1 11.2 3a9 9 0 1 0 9.8 9.8Z',
    auto: 'M12 3a9 9 0 1 0 0 18V3Zm0 0a9 9 0 0 1 0 18',
    logout: 'M9 21H3V3h6m7 4 5 5-5 5M8 12h13',
    download: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
    check: 'm5 12 4 4L19 6',
    leaf: 'M20 3C10 2 3 6 4 13c1 7 12 10 16-10ZM4 21l10-11',
    close: 'm6 6 12 12M6 18 18 6'
  };
</script>

<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>
