// Prints failures in full and one summary line, instead of Node's long default output.
export default async function* report(source) {
  let pass = 0, fail = 0;
  for await (const event of source) {
    if (event.type === 'test:pass' && event.data.details?.type !== 'suite') pass++;
    if (event.type === 'test:fail') {
      const error = event.data.details?.error;
      if (error?.failureType === 'subtestsFailed') continue;
      fail++;
      yield `\n✖ ${event.data.name}  (${event.data.file ?? ''}:${event.data.line ?? ''})\n`;
      const cause = error?.cause ?? error;
      yield String(cause?.stack ?? cause).split('\n').slice(0, 24).map(l => '    ' + l).join('\n') + '\n';
    }
    if (event.type === 'test:stdout' || event.type === 'test:stderr') yield event.data.message;
  }
  yield `\n${pass} passed, ${fail} failed\n`;
}
