from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("properties", "0047_savedsearchread_saved_read_expiry_idx"),
    ]

    operations = [
        migrations.AddField(
            model_name="property",
            name="district_pending_review",
            field=models.BooleanField(default=False),
        ),
    ]
