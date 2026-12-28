import importlib.util
import io
from pathlib import Path
import tarfile
import tempfile
import unittest

spec = importlib.util.spec_from_file_location('deployer', Path(__file__).with_name('planmeal2go-deploy.py'))
deployer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(deployer)


def archive_with(name, *, kind=tarfile.REGTYPE, contents=b'ok', size=None):
    stream = io.BytesIO()
    with tarfile.open(fileobj=stream, mode='w') as archive:
        member = tarfile.TarInfo(name)
        member.type = kind
        if kind == tarfile.SYMTYPE:
            member.linkname = '/etc'
        else:
            member.size = len(contents) if size is None else size
        archive.addfile(member, io.BytesIO(contents) if member.size else None)
    stream.seek(0)
    return stream


class ArchiveTests(unittest.TestCase):
    def test_extracts_regular_file(self):
        with tempfile.TemporaryDirectory() as directory:
            deployer.unpack(archive_with('src/app.txt'), Path(directory))
            self.assertEqual((Path(directory) / 'src/app.txt').read_bytes(), b'ok')

    def test_rejects_traversal_and_links(self):
        for name, kind in [('../escape', tarfile.REGTYPE), ('/etc/test', tarfile.REGTYPE),
                           ('link', tarfile.SYMTYPE), ('hardlink', tarfile.LNKTYPE)]:
            with self.subTest(name=name), tempfile.TemporaryDirectory() as directory:
                with self.assertRaises(ValueError):
                    deployer.unpack(archive_with(name, kind=kind), Path(directory))


if __name__ == '__main__':
    unittest.main()
