# Pega o Dante!

Jogo 3D para navegador. Corra atrás do Dante pelo parque: duas pessoas, cada uma no seu celular, ou uma pessoa contra o computador. Melhor de 3 rounds.
Não precisa de cadastro nem de assinatura.

## Colocar no ar com GitHub Pages

1. Crie um repositório **público** (por exemplo, `pega-o-dante`).
2. Em **Add file > Upload files**, envie todos os arquivos desta pasta para a raiz e confirme em **Commit changes**.
3. Abra **Settings > Pages**. Em **Source**, escolha **Deploy from a branch**, depois a branch `main` e a pasta `/ (root)`. Salve.
4. Espere alguns minutos. O endereço será `https://fernandagobi-cyber.github.io/pega-o-dante/`.

## Salas para dois celulares

Sem configurar nada, os dois celulares se encontram por servidores MQTT públicos e gratuitos (EMQX, HiveMQ e Eclipse), com as mensagens cifradas pelo código da sala. Quando a rede permite, passam sozinhos para a ligação direta. Esses servidores não têm garantia de funcionamento; quem quiser algo próprio pode usar o Firebase:

1. Em <https://console.firebase.google.com>, crie um projeto no plano gratuito (Spark).
2. Em **Realtime Database**, clique em **Criar banco de dados** e comece no modo bloqueado.
3. Na aba **Regras**, apague o que estiver lá, cole o conteúdo de `database.rules.json` e publique.
4. Em **Configurações do projeto > Seus apps**, registre um app da Web e copie os dados para `firebase-config.js`. O `databaseURL` é obrigatório.

Os dados do `firebase-config.js` podem ficar públicos. Quem protege o banco são as regras: só existem salas, ninguém consegue listá-las e quem tem o código entra. As salas somem quando os jogadores saem.

## Arquivos

| Arquivo | O que é |
| --- | --- |
| `index.html` | O jogo completo: gráficos, músicas, sons e regras |
| `sala.js` | Criação e entrada em salas (retransmissor público ou Firebase) |
| `firebase-config.js` | Dados do seu projeto Firebase |
| `database.rules.json` | Regras de segurança do banco |
| `three.js`, `mqtt.js`, `firebase-app.js`, `firebase-database.js` | Bibliotecas |

## Créditos

Three.js e MQTT.js (licença MIT), Firebase JS SDK (Apache 2.0). Efeitos sonoros a partir de gravações CC0 do Freesound, reunidas no ESC-50, e do pacote @fastmotion/sfx.
