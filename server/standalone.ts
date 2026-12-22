import path from 'path';
import { bootServer, resolveProjectRoot, shutdownServer } from './index';

async function main() {
  const projectRoot = resolveProjectRoot(__dirname);
  const userDataPath = path.join(projectRoot, 'data-dev');
  const result = await bootServer({
    userDataPath,
    projectRoot,
  });
  console.log(`管理页: ${result.adminUrl}`);
  console.log('按 Ctrl+C 退出');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

process.on('SIGINT', () => {
  void shutdownServer().then(() => process.exit(0));
});
process.on('SIGTERM', () => {
  void shutdownServer().then(() => process.exit(0));
});
